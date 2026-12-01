'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');
const { spawn, spawnSync } = require('node:child_process');
const { X509Certificate, createHash } = require('node:crypto');

async function run() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-credential-tour-'));
  const key = path.join(temp, 'key.pem');
  const cert = path.join(temp, 'cert.pem');
  const password = 'NexioFixturePassword729';
  let server;
  try {
    const result = spawnSync(process.env.NEXIO_OPENSSL || 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
      '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'
    ], { stdio: 'ignore', env: { ...process.env, MSYS2_ARG_CONV_EXCL: '*' } });
    if (result.status !== 0) throw new Error('Install OpenSSL or set NEXIO_OPENSSL to its executable path');
    const pem = fs.readFileSync(cert);
    const publicKey = new X509Certificate(pem).publicKey.export({ type: 'spki', format: 'der' });
    const spki = createHash('sha256').update(publicKey).digest('base64');
    server = https.createServer({ key: fs.readFileSync(key), cert: pem }, (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<!doctype html><form action="/login" method="post"><input id="u" autocomplete="username"><input type="password" id="p"><button id="go" type="submit">Sign in</button></form>');
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const port = server.address().port;
    const origin = 'https://127.0.0.1:' + port;
    const otherOrigin = 'https://localhost:' + port;

    function setup(sourceOrigin, alternateOrigin, password) {
      document.querySelector('#onb')?.remove();
      S.settings.sleepWhenLowMemory = false;
      window.credentialMessages = [];
      window.credentialOrigin = sourceOrigin;
      window.credentialOtherOrigin = alternateOrigin;
      window.credentialPassword = password;
      window.fillPrompt = () => document.querySelector('#pw-bar.show select[aria-label="Account"]')?.closest('#pw-bar');
      window.waitForCredentialView = async (tab, reason, expectedOrigin = new URL(tab.url).origin) => {
        const deadline = Date.now() + 10000;
        while (Date.now() < deadline) {
          const view = tab.view;
          if (tab.ready && view && !tab.loading && URL.parse(view.getURL())?.origin === expectedOrigin) {
            const formReady = await view.executeJavaScript("Boolean(document.querySelector('#p'))").catch(() => false);
            if (formReady) return view;
          }
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw new Error('Credential fixture did not load for ' + reason + ': ' + (tab.error?.desc || tab.view?.getURL() || 'no guest URL'));
      };
      window.openCredentialTab = (url, options) => {
        const tab = createTab(url, options);
        tab.view?.addEventListener('console-message', event => credentialMessages.push(event.message));
        return tab;
      };
      window.pressPasswordField = async view => {
        document.querySelector('#url').focus();
        view.focus();
        const point = await view.executeJavaScript("(() => { const r = document.querySelector('#p').getBoundingClientRect(); return {x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2)}; })()");
        view.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point });
        view.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point });
        await new Promise(resolve => setTimeout(resolve, 300));
      };
      window.credentialLogin = openCredentialTab(sourceOrigin);
    }

    async function submit() {
      const view = await waitForCredentialView(credentialLogin, 'initial login', credentialOrigin);
      if (await view.executeJavaScript('typeof window.emi') !== 'undefined') throw new Error('Shell bridge reached HTTPS fixture');
      view.focus();
      await view.executeJavaScript("document.querySelector('#u').value = 'fixture-user'; document.querySelector('#p').focus()");
      for (const keyCode of credentialPassword) view.sendInputEvent({ type: 'char', keyCode });
      await new Promise(r => setTimeout(r, 300));
      if (!await view.executeJavaScript("Boolean(document.querySelector('#p').value)")) throw new Error('Password field did not receive trusted input');
      const point = await view.executeJavaScript("(() => { const r = document.querySelector('#go').getBoundingClientRect(); return {x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2)}; })()");
      view.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point });
      view.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point });
    }

    function checkSavePrompt() {
      const prompt = [...nxPwPrompts.values()].find(item => !item.fill);
      if (!prompt || prompt.origin !== credentialOrigin || prompt.username !== 'fixture-user') throw new Error('Password save prompt missing or misattributed');
    }

    async function checkSaved() {
      const entries = await api.pw.list();
      if (entries.length !== 1 || await api.pw.reveal(entries[0].id) !== credentialPassword) throw new Error('Vault round-trip failed');
      window.credentialFill = credentialLogin;
    }

    async function checkFillPrompt() {
      const view = credentialFill.view;
      for (let attempt = 0; attempt < 4 && !fillPrompt(); attempt++) {
        await pressPasswordField(view);
      }
      const menu = fillPrompt();
      if (!menu || !menu.textContent.includes(credentialOrigin)) throw new Error('Browser password menu missing or misattributed');
      if (await view.executeJavaScript("Boolean(document.querySelector('nexio-autofill'))")) throw new Error('Browser inserted its account chooser into the page');
    }

    async function checkFilled() {
      const view = credentialFill.view;
      if (await view.executeJavaScript("document.querySelector('#p').value") !== credentialPassword) throw new Error('Selected login was not filled');

      for (const next of [credentialOrigin + '/next', credentialOtherOrigin]) {
        await pressPasswordField(view);
        if (!fillPrompt()) throw new Error('Password menu missing before navigation');
        await view.loadURL(next);
        await new Promise(resolve => setTimeout(resolve, 250));
        if (fillPrompt()) throw new Error('Password menu survived document navigation');
        if (await view.executeJavaScript("document.querySelector('#p').value")) throw new Error('The new document received a password');
      }
      await view.loadURL(credentialOrigin + '/next');
    }

    async function checkExcluded() {
      for (const [url, options, reason] of [
        [credentialOtherOrigin, {}, 'different HTTPS origin'],
        [credentialOrigin, { incognito: true }, 'incognito tab'],
        [credentialOrigin, { google: true }, 'Google partition']
      ]) {
        const tab = openCredentialTab(url, options);
        const view = await waitForCredentialView(tab, reason);
        await pressPasswordField(view);
        if (fillPrompt() || await view.executeJavaScript("Boolean(document.querySelector('#p').value)")) {
          throw new Error('Autofill appeared on ' + reason);
        }
      }
      if (!(await api.pw.setPin('4321')).ok) throw new Error('Could not set fixture PIN');
      await api.pw.lock();
      activate(credentialFill);
      const view = await waitForCredentialView(credentialFill, 'vault lock');
      await view.reload();
      await pressPasswordField(await waitForCredentialView(credentialFill, 'vault lock'));
      if (fillPrompt() || await view.executeJavaScript("Boolean(document.querySelector('#p').value)")) {
        throw new Error('Autofill appeared while vault was locked');
      }
      if (credentialMessages.some(message => message.includes(credentialPassword))) throw new Error('Credential appeared in the guest console');
      console.log('NEXIO-CREDENTIAL-TOUR-END');
    }

    async function checkOneClick() {
      S.settings.passwordAutoFill = true;
      saveSettings();
      activate(credentialFill);
      const view = await waitForCredentialView(credentialFill, 'one-click autofill');
      await new Promise(resolve => setTimeout(resolve, 300));
      await pressPasswordField(view);
      const values = await view.executeJavaScript("[document.querySelector('#u').value, document.querySelector('#p').value]");
      if (values[0] !== 'fixture-user' || values[1] !== credentialPassword || fillPrompt()) {
        throw new Error('One-click autofill did not fill the single account ' +
          JSON.stringify({ username: values[0] === 'fixture-user', password: values[1] === credentialPassword, picker: !!fillPrompt() }));
      }
    }

    async function checkMultipleAccounts() {
      await api.pw.add(credentialOrigin, 'second-user', 'SecondFixturePassword');
      await credentialFill.view.loadURL(credentialOrigin + '/accounts');
      const view = await waitForCredentialView(credentialFill, 'multiple saved accounts');
      await pressPasswordField(view);
      if (fillPrompt()?.querySelector('select').options.length !== 2 ||
          await view.executeJavaScript("Boolean(document.querySelector('#p').value)")) {
        throw new Error('Multiple saved accounts did not require a choice');
      }
    }

    const steps = [
      ['open', '(' + setup + ')(' + [origin, otherOrigin, password].map(value => JSON.stringify(value)).join(',') + ')', 1300],
      ['submit', '(' + submit + ')()', 1200],
      ['save', '(' + checkSavePrompt + ')()', 500, false, '#pw-bar.show [data-a="save"]'],
      ['saved', '(' + checkSaved + ')()', 350],
      ['fill', '(' + checkFillPrompt + ')()', 500, false, '#pw-bar.show [data-a="save"]'],
      ['filled', '(' + checkFilled + ')()', 350],
      ['automatic', '(' + checkOneClick + ')()', 350],
      ['multiple', '(' + checkMultipleAccounts + ')()', 350],
      ['exclusions', '(' + checkExcluded + ')()', 350]
    ];

    const child = spawn(require('electron'), ['.', '--host-resolver-rules=MAP localhost 127.0.0.1', '--ignore-certificate-errors-spki-list=' + spki], {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env, EMI_PROFILE: path.join(temp, 'profile'), EMI_SHOTS: temp, EMI_DEBUG: '1',
        EMI_STEPS: JSON.stringify(steps)
      },
      timeout: 75000
    });
    const output = [];
    child.stdout.on('data', buffer => output.push(buffer));
    child.stderr.on('data', buffer => output.push(buffer));
    const status = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    const logs = Buffer.concat(output).toString();
    console.log(logs.replaceAll(password, '[fixture password]'));
    if (status !== 0 || !logs.includes('NEXIO-CREDENTIAL-TOUR-END') ||
        logs.includes('step error') || logs.includes(password)) throw new Error('Credential tour failed');
  } finally {
    server?.close();
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
