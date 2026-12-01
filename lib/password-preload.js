'use strict';

const { ipcRenderer } = require('electron');

// The isolated preload keeps the live form controls and receives fill data.
if (process.isMainFrame && location.protocol === 'https:' &&
    !['accounts.google.com', 'accounts.youtube.com'].includes(location.hostname)) {
  const origin = location.origin;
  const edited = new WeakSet();
  let candidate = null;
  let sequence = 0;
  let applying = false;

  const visible = field => field instanceof HTMLInputElement && field.isConnected &&
    !field.disabled && !field.readOnly && field.type !== 'hidden' &&
    field.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const passwordFields = form => [...(form || document).querySelectorAll('input[type=password]')]
    .filter(field => visible(field) && field.form === form);
  const isUsername = field => visible(field) && ['text', 'email', 'tel'].includes(field.type) &&
    (field.type === 'email' || /user|mail|login|account|phone/i.test(field.name + field.id + field.autocomplete));
  const sameOrigin = url => {
    try { return new URL(url).origin === origin; } catch { return false; }
  };
  const formAction = (form, submitter) =>
    submitter?.hasAttribute('formaction') ? submitter.formAction : (form?.action || document.URL);
  const safeActions = form => !form || [...form.elements].every(control =>
    !['submit', 'image'].includes(control.type) || sameOrigin(formAction(form, control)));
  const isPostForm = form => form?.method === 'post' && [...form.elements].every(control =>
    !['submit', 'image'].includes(control.type) || !control.hasAttribute('formmethod') || control.formMethod === 'post');
  const isNewPassword = field => field.autocomplete.toLowerCase().split(/\s+/).includes('new-password');
  const usernameFor = password => {
    const fields = [...(password.form || document).querySelectorAll('input')];
    const i = fields.indexOf(password);
    return fields.slice(0, i).reverse().find(field => isUsername(field) && field.form === password.form) || null;
  };

  function cancelChoice() {
    if (!candidate) return;
    ipcRenderer.send('guest-password:cancel-choose', candidate.sequence);
    candidate = null;
  }

  function setValue(field, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function choose(field, singleClick = false) {
    if (applying || !visible(field) || !navigator.userActivation.isActive) return;
    if (candidate?.field === field && !singleClick) return;
    if (singleClick && document.activeElement !== field) return;
    cancelChoice();
    if (field.type !== 'password' && !isUsername(field)) return;
    const form = field.form;
    const action = formAction(form);
    if (!sameOrigin(action) || !safeActions(form)) return;
    const fields = passwordFields(form);
    const password = field.type === 'password' ? field : fields.length === 1 ? fields[0] : null;
    if (!password) return;
    const generate = isNewPassword(password);
    const username = generate ? null : field === password ? usernameFor(password) : field;
    const targets = generate ? fields.filter(isNewPassword) : [password];
    const automatic = singleClick && !generate && isPostForm(form) && fields.length === 1 && !password.value;
    const request = { sequence: ++sequence, field };
    candidate = request;
    const result = await ipcRenderer.invoke('guest-password:choose', origin, request.sequence, generate, automatic).catch(() => null);
    if (candidate !== request) return;
    candidate = null;
    const valid = () => document.activeElement === field && visible(field) &&
      field.form === form && formAction(form) === action && safeActions(form) &&
      (!username || (isUsername(username) && username.form === form)) &&
      targets.every(target => visible(target) && target.type === 'password' && target.form === form);
    if (!result || !valid()) return;
    if (result.automatic && (!document.hasFocus() || !automatic || password.value ||
        !isPostForm(form) || passwordFields(form).length !== 1 || isNewPassword(password) ||
        (username?.value && username.value !== result.username))) {
      if (document.hasFocus()) void choose(field);
      return;
    }
    applying = true;
    try {
      if (username && typeof result.username === 'string' && result.username) setValue(username, result.username);
      for (const target of targets) {
        if (!valid()) break;
        edited.add(target);
        setValue(target, result.password);
      }
    } finally {
      applying = false;
    }
  }

  document.addEventListener('input', event => {
    if (event.isTrusted && event.target instanceof HTMLInputElement && event.target.type === 'password') edited.add(event.target);
  }, true);
  document.addEventListener('submit', event => {
    if (!event.isTrusted || !navigator.userActivation.isActive || !(event.target instanceof HTMLFormElement) ||
        !sameOrigin(formAction(event.target, event.submitter))) return;
    const fields = passwordFields(event.target).filter(field => edited.has(field) && field.value);
    if (!fields.length) return;
    const password = fields.find(field => field.autocomplete.split(/\s+/).includes('new-password')) || fields[0];
    const username = usernameFor(password)?.value || '';
    ipcRenderer.send('guest-password:save', origin, username.slice(0, 300), password.value);
  }, true);
  document.addEventListener('focusin', event => {
    if (applying) return;
    if (candidate && candidate.field !== event.target) cancelChoice();
  }, true);
  document.addEventListener('click', event => {
    if (event.isTrusted && event.button === 0) void choose(event.target, true);
  }, true);
  document.addEventListener('keydown', event => {
    if (!event.isTrusted) return;
    if (event.key === 'Escape') cancelChoice();
    if (event.altKey && event.key === 'ArrowDown' && visible(event.target)) {
      event.preventDefault();
      cancelChoice();
      void choose(event.target);
    }
  }, true);
}
