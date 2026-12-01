'use strict';

// Site graph canvas: an Obsidian-style live force simulation. It only animates
// while the layout is settling, a node is dragged or a transition runs, so a
// parked sidebar never keeps a loop alive.

const SITE_GRAPH_COLORS = { teal: '#49c9b5', lilac: '#bc96ed', amber: '#e3ae64', blue: '#79aef1', rose: '#e78da9', green: '#a7c77d' };
// Filters run in the main process (lib/site-graph.js viewOptions clamps them);
// display and force settings only affect drawing here.
const SITE_GRAPH_DEFAULTS = {
  days: 60, minStrength: 0, orphans: false, bookmarks: true, collections: true, learned: true, maxSites: 70, linksPerSite: 5, groupBy: 'community', tightness: 1,
  nodeSize: 1, sizeByUsage: true, linkThickness: 1, textFade: .7, halos: true, animate: true,
  center: .5, repel: 1, linkForce: 1, linkDistance: 1
};
const SITE_GRAPH_SERVER_KEYS = ['days', 'minStrength', 'orphans', 'bookmarks', 'collections', 'learned', 'maxSites', 'linksPerSite', 'groupBy', 'tightness'];
const SITE_GRAPH_CONTROLS = {
  Filters: [
    ['days', 'Recent activity', 1, 60, 1, ' days'], ['minStrength', 'Minimum link strength', 0, 1, .05],
    ['maxSites', 'Maximum sites', 10, 120, 1], ['linksPerSite', 'Connections per site', 1, 12, 1],
    ['orphans', 'Show unconnected sites'], ['bookmarks', 'Use bookmark folders to suggest links'], ['collections', 'Use workspaces and reading topics'], ['learned', 'Show learned links in bookmark graphs'],
    ['groupBy', 'Group by', [['community', 'Relationships'], ['topic', 'Topic'], ['folder', 'Bookmark folder']]], ['tightness', 'Community resolution', .3, 3, .1]
  ],
  Display: [
    ['sizeByUsage', 'Size nodes by usage'], ['nodeSize', 'Node size', .5, 2, .1], ['linkThickness', 'Link thickness', .4, 2.5, .1],
    ['textFade', 'Zoom needed for labels', 0, 2, .05], ['halos', 'Group halos'], ['animate', 'Animate layout']
  ],
  Forces: [
    ['center', 'Center pull', 0, 2, .05], ['repel', 'Node repulsion', .1, 3, .1],
    ['linkForce', 'Link pull', .05, 2, .05], ['linkDistance', 'Link distance', .4, 2.5, .1]
  ]
};

function siteGraphParams() {
  const saved = S.settings.siteGraph;
  const params = { ...SITE_GRAPH_DEFAULTS };
  if (saved && typeof saved === 'object') for (const [key, , min, max] of Object.values(SITE_GRAPH_CONTROLS).flat()) {
    if (typeof min === 'number' && Number.isFinite(saved[key])) params[key] = Math.min(max, Math.max(min, saved[key]));
    else if (Array.isArray(min) && min.some(([value]) => value === saved[key])) params[key] = saved[key];
    else if (min === undefined && typeof saved[key] === 'boolean') params[key] = saved[key];
  }
  return params;
}

const graphHash = text => {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return (n >>> 0) / 4294967296;
};
const clamp01 = value => Math.max(0, Math.min(1, value));

class SiteGraphCanvas {
  constructor(canvas, select, open, pin) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.select = select;
    this.open = open;
    this.pin = pin;
    this.params = siteGraphParams();
    this.view = { nodes: [], links: [], groups: [] };
    this.sim = new Map();
    this.edges = [];
    this.alpha = 0;
    this.alphaTarget = 0;
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.pins = new Map();
    this.focusAmount = 0;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    canvas.addEventListener('pointercancel', () => this.release());
    canvas.addEventListener('pointerleave', () => { if (!this.drag && this.hover) { this.hover = null; this.run(); } });
    canvas.addEventListener('dblclick', e => { const hit = this.hit(this.pointer(e)); if (hit) this.open(hit); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0018), this.pointer(e)); }, { passive: false });
    canvas.addEventListener('keydown', e => this.key(e));
  }

  destroy() {
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = null;
    this.dead = true;
  }

  readTheme() {
    const style = getComputedStyle(this.canvas);
    this.theme = { ink: style.getPropertyValue('--text').trim() || '#ddd', bg: style.getPropertyValue('--bg').trim() || '#111', accent: style.getPropertyValue('--accent').trim() || '#79aef1' };
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const dpr = Math.min(2, devicePixelRatio * (S.settings.uiScale / 100));
    if (this.width !== width || this.height !== height || this.dpr !== dpr) {
      this.width = width; this.height = height; this.dpr = dpr;
      this.canvas.width = Math.ceil(width * dpr);
      this.canvas.height = Math.ceil(height * dpr);
      if (!this.cameraMoved) this.fit(false);
    }
    this.readTheme();
    this.run();
  }

  setParams(params) {
    const layout = ['nodeSize', 'sizeByUsage', 'center', 'repel', 'linkForce', 'linkDistance'].some(key => params[key] !== this.params[key]);
    this.params = { ...params };
    if (!this.view.nodes.length) return;
    if (layout) this.buildEdges();
    if (layout) this.kick(.5); else this.run();
  }

  // Drops every session pin and lays the graph out again from scratch.
  restart() {
    this.pins.clear();
    this.sim.clear();
    this.seed(this.view);
    this.buildEdges();
    this.cameraMoved = false;
    this.kick(1);
  }

  update(view, options = {}) {
    const boardChanged = view.boardId !== this.view.boardId;
    if (boardChanged) { this.pins.clear(); this.sim.clear(); }
    const key = JSON.stringify([view.nodes.map(node => [node.id, node.position, node.size, node.count]), view.links.map(link => [link.id, link.strength]), view.groups.map(group => group.members)]);
    const oldEmpty = !this.view.nodes.length;
    this.view = view;
    this.options = options;
    if (this.hover && !view.nodes.some(node => node.id === this.hover)) this.hover = null;
    this.readTheme();
    if (key !== this.layoutKey || boardChanged) {
      const fresh = boardChanged || oldEmpty || !this.sim.size;
      this.layoutKey = key;
      this.seed(view);
      this.buildEdges();
      if (fresh) {
        // Warm up off screen so the first frame is already readable.
        this.alpha = 1;
        for (let i = 0; i < 90; i++) this.tick();
        this.fit(false);
        this.cameraMoved = false;
      }
      this.kick(fresh ? this.alpha : .35);
      return;
    }
    this.run();
  }

  radius(node) {
    const p = this.params;
    if (node.kind === 'folder') return Math.min(15, 5 + Math.sqrt(node.count || 1) * 1.4) * p.nodeSize;
    return (3.4 + (p.sizeByUsage ? (node.size || 0) * 9.5 : 2.6)) * p.nodeSize;
  }

  seed(view) {
    const old = this.sim;
    const sim = new Map();
    const where = new Map();
    view.groups.forEach((group, g) => group.members.forEach((id, i) => where.set(id, [g, i])));
    const orbit = view.groups.length > 1 ? 70 + Math.sqrt(view.nodes.length) * 16 : 0;
    const neighbors = new Map();
    for (const link of view.links) {
      if (!neighbors.has(link.a)) neighbors.set(link.a, []);
      if (!neighbors.has(link.b)) neighbors.set(link.b, []);
      neighbors.get(link.a).push(link.b); neighbors.get(link.b).push(link.a);
    }
    for (const node of view.nodes) {
      const previous = old.get(node.id);
      const item = previous ? { ...previous, node } : { id: node.id, node, vx: 0, vy: 0 };
      if (!previous) {
        const anchor = (neighbors.get(node.id) || []).map(id => old.get(id)).find(Boolean);
        const angle = graphHash(node.id) * Math.PI * 2;
        if (anchor) {
          item.x = anchor.x + Math.cos(angle) * 34; item.y = anchor.y + Math.sin(angle) * 34;
        } else {
          const [g, i] = where.get(node.id) || [0, 0];
          const center = g * 2.39996 - Math.PI / 2;
          const spread = 18 + 14 * Math.sqrt(i);
          item.x = Math.cos(center) * orbit * Math.sqrt(g ? 1 : .2) + Math.cos(i * 2.39996 + angle * .1) * spread;
          item.y = Math.sin(center) * orbit * Math.sqrt(g ? 1 : .2) + Math.sin(i * 2.39996 + angle * .1) * spread;
        }
      }
      const fixed = node.position || this.pins.get(node.id);
      item.fx = fixed ? fixed.x : null;
      item.fy = fixed ? fixed.y : null;
      if (fixed) { item.x = fixed.x; item.y = fixed.y; }
      sim.set(node.id, item);
    }
    for (const id of this.pins.keys()) if (!sim.has(id)) this.pins.delete(id);
    this.sim = sim;
    this.list = [...sim.values()];
  }

  buildEdges() {
    const p = this.params;
    const groupOf = new Map(this.view.groups.flatMap(group => group.members.map(id => [id, group])));
    const degree = new Map();
    for (const link of this.view.links) for (const id of [link.a, link.b]) degree.set(id, (degree.get(id) || 0) + 1);
    for (const item of this.list) { item.r = this.radius(item.node); item.group = groupOf.get(item.id); }
    this.edges = this.view.links.map(link => {
      const s = this.sim.get(link.a), t = this.sim.get(link.b);
      if (!s || !t) return null;
      const ds = degree.get(link.a), dt = degree.get(link.b);
      const same = s.group && s.group === t.group;
      const strength = link.strength ?? Math.min(1, (link.weight || 1) / 4);
      return {
        link, s, t, bias: ds / (ds + dt), same,
        k: p.linkForce * (.3 + .7 * strength) / Math.min(ds, dt),
        distance: (link.kind === 'tree' ? 34 : 46) * p.linkDistance * (same ? 1 : 1.6) + s.r + t.r
      };
    }).filter(Boolean);
  }

  tick() {
    const p = this.params, alpha = this.alpha, list = this.list;
    const repel = 140 * p.repel;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > 250_000) continue;
        if (d2 < .01) { dx = graphHash(a.id + b.id) - .5; dy = graphHash(b.id + a.id) - .5; d2 = dx * dx + dy * dy + .01; }
        const k = repel * alpha / Math.max(d2, 30);
        a.vx -= dx * k; a.vy -= dy * k; b.vx += dx * k; b.vy += dy * k;
        const room = a.r + b.r + 7;
        if (d2 < room * room) {
          const d = Math.sqrt(d2), push = (room - d) / d * .35;
          a.vx -= dx * push; a.vy -= dy * push; b.vx += dx * push; b.vy += dy * push;
        }
      }
    }
    for (const { s, t, k, bias, distance } of this.edges) {
      let dx = t.x + t.vx - s.x - s.vx, dy = t.y + t.vy - s.y - s.vy;
      const d = Math.hypot(dx, dy) || 1;
      const pull = (d - distance) / d * alpha * k;
      dx *= pull; dy *= pull;
      t.vx -= dx * bias; t.vy -= dy * bias;
      s.vx += dx * (1 - bias); s.vy += dy * (1 - bias);
    }
    // Members drift toward their group's center so communities read as islands.
    const centers = new Map();
    for (const item of list) {
      if (!item.group || item.group.members.length < 2) continue;
      const c = centers.get(item.group) || { x: 0, y: 0, n: 0 };
      c.x += item.x; c.y += item.y; c.n++;
      centers.set(item.group, c);
    }
    const gravity = (.008 + p.center * .07) * alpha;
    for (const item of list) {
      const c = centers.get(item.group);
      if (c) { item.vx += (c.x / c.n - item.x) * .035 * alpha; item.vy += (c.y / c.n - item.y) * .035 * alpha; }
      item.vx -= item.x * gravity; item.vy -= item.y * gravity;
      if (item.fx != null) { item.x = item.fx; item.y = item.fy; item.vx = item.vy = 0; continue; }
      item.vx *= .58; item.vy *= .58;
      item.x = Math.max(-4000, Math.min(4000, item.x + item.vx));
      item.y = Math.max(-4000, Math.min(4000, item.y + item.vy));
    }
    this.alpha += (this.alphaTarget - this.alpha) * .028;
  }

  kick(alpha = .5) {
    this.alpha = Math.max(this.alpha, alpha);
    if ((!this.params.animate || !dur(1)) && !this.drag) {
      for (let i = 0; i < 300 && this.alpha > .005; i++) this.tick();
      this.alpha = 0;
      if (!this.cameraMoved) this.fit(false);
    }
    this.run();
  }

  run() {
    if (this.frame || this.dead) return;
    this.frame = requestAnimationFrame(() => this.step());
  }

  step() {
    this.frame = null;
    if (!this.canvas.isConnected) return this.destroy();
    if (!this.width || !this.canvas.clientWidth) return; // Hidden: resize() resumes.
    let busy = false;
    if (this.alpha > .005 || this.alphaTarget) {
      this.tick();
      busy = true;
      if (this.alpha <= .005 && !this.alphaTarget && !this.cameraMoved) this.fit();
    }
    const focus = this.hover || this.options?.selected || null;
    if (focus) this.lastFocus = focus;
    const goal = focus ? 1 : 0;
    if (this.params.animate && dur(1) && Math.abs(this.focusAmount - goal) > .01) { this.focusAmount += (goal - this.focusAmount) * .22; busy = true; } else this.focusAmount = goal;
    if (this.cameraGoal) {
      const c = this.camera, g = this.cameraGoal;
      c.x += (g.x - c.x) * .2; c.y += (g.y - c.y) * .2; c.zoom += (g.zoom - c.zoom) * .2;
      if (Math.abs(g.zoom - c.zoom) < .002 && Math.hypot(g.x - c.x, g.y - c.y) < .3) { Object.assign(c, g); this.cameraGoal = null; }
      busy = true;
    }
    this.draw();
    if (busy) this.run();
  }

  fit(animate = true) {
    if (!this.width) return;
    const items = this.list || [];
    const pad = item => item.r + 14;
    const left = Math.min(0, ...items.map(p => p.x - pad(p))), right = Math.max(0, ...items.map(p => p.x + pad(p)));
    const top = Math.min(0, ...items.map(p => p.y - pad(p))), bottom = Math.max(0, ...items.map(p => p.y + pad(p) + 12));
    const zoom = Math.min(1.6, Math.max(.15, Math.min((this.width - 40) / (right - left || 1), (this.height - 70) / (bottom - top || 1)))) || 1;
    const goal = { x: (left + right) / 2, y: (top + bottom) / 2 + 12 / zoom, zoom };
    this.cameraMoved = false;
    if (animate && this.params.animate && dur(1)) { this.cameraGoal = goal; this.run(); } else { this.camera = goal; this.cameraGoal = null; this.run(); }
  }

  screen(point) { return { x: (point.x - this.camera.x) * this.camera.zoom + this.width / 2, y: (point.y - this.camera.y) * this.camera.zoom + this.height / 2 }; }
  world(point) { return { x: (point.x - this.width / 2) / this.camera.zoom + this.camera.x, y: (point.y - this.height / 2) / this.camera.zoom + this.camera.y }; }
  scale() { return Math.min(1.8, Math.max(.55, Math.sqrt(this.camera.zoom))); }
  pointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * this.width / rect.width, y: (e.clientY - rect.top) * this.height / rect.height };
  }
  zoom(factor, anchor = { x: this.width / 2, y: this.height / 2 }) {
    this.cameraMoved = true;
    this.cameraGoal = null;
    const old = this.camera.zoom;
    const next = Math.max(.15, Math.min(4, old * factor));
    this.camera.x += (anchor.x - this.width / 2) * (1 / old - 1 / next);
    this.camera.y += (anchor.y - this.height / 2) * (1 / old - 1 / next);
    this.camera.zoom = next;
    this.run();
  }

  hit(point) {
    let best = null, distance = Infinity;
    const scale = this.scale();
    for (const item of this.list || []) {
      const screen = this.screen(item);
      const next = Math.hypot(point.x - screen.x, point.y - screen.y);
      if (next < Math.max(10, item.r * scale + 5) && next < distance) { best = item.id; distance = next; }
    }
    return best;
  }

  down(e) {
    if (e.button !== 0) return;
    const point = this.pointer(e);
    this.drag = { point, id: this.hit(point), moved: false };
    this.canvas.setPointerCapture(e.pointerId);
  }

  move(e) {
    const point = this.pointer(e);
    if (!this.drag) {
      const hover = this.hit(point);
      if (this.hover !== hover) { this.hover = hover; this.canvas.style.cursor = hover ? 'pointer' : ''; this.run(); }
      return;
    }
    const dx = point.x - this.drag.point.x, dy = point.y - this.drag.point.y;
    if (!this.drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!this.drag.moved && this.drag.id) { this.alphaTarget = .25; this.alpha = Math.max(this.alpha, .25); }
    this.drag.moved = true;
    this.canvas.dataset.dragging = '';
    this.drag.point = point;
    const item = this.sim.get(this.drag.id);
    if (item) {
      const target = this.world(point);
      item.fx = item.x = target.x; item.fy = item.y = target.y;
    } else {
      this.cameraMoved = true;
      this.cameraGoal = null;
      this.camera.x -= dx / this.camera.zoom; this.camera.y -= dy / this.camera.zoom;
    }
    this.run();
  }

  up() {
    const drag = this.drag;
    if (drag && !drag.moved) this.select(drag.id);
    const item = this.sim.get(drag?.id);
    if (drag?.moved && item) {
      // Dropped nodes stay where they were put, like pinning in Obsidian.
      if (this.view.kind === 'board') this.pin(drag.id, { x: item.x, y: item.y });
      else this.pins.set(drag.id, { x: item.x, y: item.y });
    }
    this.release();
  }

  release() {
    this.drag = null;
    this.alphaTarget = 0;
    delete this.canvas.dataset.dragging;
    this.run();
  }

  key(e) {
    const offset = (e.shiftKey ? 48 : 20) / this.camera.zoom;
    switch (e.key) {
      case '+': case '=': this.zoom(1.2); break;
      case '-': this.zoom(.83); break;
      case '0': this.fit(); break;
      case 'ArrowLeft': this.camera.x -= offset; break;
      case 'ArrowRight': this.camera.x += offset; break;
      case 'ArrowUp': this.camera.y -= offset; break;
      case 'ArrowDown': this.camera.y += offset; break;
      default: return;
    }
    e.preventDefault();
    if (e.key.startsWith('Arrow')) { this.cameraMoved = true; this.cameraGoal = null; }
    this.run();
  }

  label(g, text, x, y, alpha, bold) {
    if (alpha <= .02) return;
    g.globalAlpha = alpha;
    g.font = `${bold ? '600 11.5px' : '11px'} system-ui`;
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = 3.2;
    g.strokeStyle = this.theme.bg;
    g.strokeText(text, x, y, 160);
    g.fillStyle = this.theme.ink;
    g.fillText(text, x, y, 160);
  }

  placeLabels(g, labels, occupied) {
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    labels.sort((a, b) => b.priority - a.priority);
    for (const { text, x, y, offsets, alpha, priority } of labels) {
      const bold = priority > 1;
      g.font = `${bold ? '600 11.5px' : '11px'} system-ui`;
      const half = Math.min(80, g.measureText(text).width / 2) + 3;
      const place = (dx, dy) => {
        const cx = Math.max(half + 4, Math.min(this.width - half - 4, x + dx));
        const cy = y + dy;
        return { cx, cy, left: cx - half, right: cx + half, top: cy - 11, bottom: cy + 3 };
      };
      const candidates = offsets.map(([dx, dy]) => place(dx, dy)).filter(box => box.top >= 3 && box.bottom <= this.height - 4);
      const box = candidates.find(candidate => !occupied.some(other => intersects(candidate, other))) || (priority === 3 ? candidates[0] : null);
      if (!box) continue;
      occupied.push(box);
      this.label(g, text, box.cx, box.cy, alpha, bold);
    }
  }

  draw() {
    if (!this.width || !this.options || !this.theme) return;
    const { context: g, dpr, width, height, params: p, theme } = this;
    const { nodes, links, groups } = this.view;
    const { selected, matches } = this.options;
    const focus = this.hover || selected || (this.focusAmount > 0 ? this.lastFocus : null);
    if (focus !== this.neighborFocus || links !== this.neighborLinks) {
      this.neighborFocus = focus;
      this.neighborLinks = links;
      this.neighbors = new Set(links.filter(link => link.a === focus || link.b === focus).flatMap(link => [link.a, link.b]));
    }
    const fade = this.focusAmount;
    const scale = this.scale();
    const colors = new Map(groups.flatMap(group => group.members.map(id => [id, SITE_GRAPH_COLORS[group.color]])));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const plotted = new Map(this.list.map(item => [item.id, this.screen(item)]));
    const labels = [];
    if (p.halos) for (const group of groups) {
      if (group.members.length < 2) continue;
      const members = group.members.map(id => plotted.get(id)).filter(Boolean);
      if (members.length < 2) continue;
      const color = SITE_GRAPH_COLORS[group.color];
      const x = members.reduce((sum, q) => sum + q.x, 0) / members.length;
      const y = members.reduce((sum, q) => sum + q.y, 0) / members.length;
      const radius = Math.max(34, ...members.map(q => Math.hypot(x - q.x, y - q.y) + 26 * scale));
      const glow = g.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, color + '26'); glow.addColorStop(.7, color + '12'); glow.addColorStop(1, color + '00');
      g.globalAlpha = 1 - fade * .5;
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, radius, 0, Math.PI * 2); g.fill();
    }
    for (const group of groups) {
      if (!group.title || group.members.length < 2) continue;
      const members = group.members.map(id => plotted.get(id)).filter(Boolean);
      if (!members.length) continue;
      const x = members.reduce((sum, point) => sum + point.x, 0) / members.length;
      labels.push({ text: group.title.slice(0, 26), x, y: Math.min(...members.map(q => q.y)) - 16 * scale - 8,
        offsets: [[0, 0], [0, -13], [32, 0], [-32, 0], [0, -26]], alpha: (1 - fade * .6) * .9, priority: 2 });
    }
    g.lineCap = 'round';
    for (const link of links) {
      const a = plotted.get(link.a), b = plotted.get(link.b);
      if (!a || !b) continue;
      const lit = focus && (link.a === focus || link.b === focus);
      const same = colors.get(link.a) && colors.get(link.a) === colors.get(link.b);
      const strength = link.strength ?? .5;
      g.globalAlpha = matches ? (matches.has(link.a) && matches.has(link.b) ? .5 : .07) : lit ? .92 : (.24 + strength * .3) * (1 - fade * .72);
      g.strokeStyle = lit ? theme.accent : same ? colors.get(link.a) : theme.ink;
      g.lineWidth = (.55 + strength * 1.3) * p.linkThickness * scale * (lit ? 1.45 : 1);
      g.setLineDash(link.kind === 'inferred' ? [1.5 * scale, 4 * scale] : link.kind === 'learned' ? [4 * scale, 4 * scale] : []);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    g.setLineDash([]);
    const order = [...this.list].sort((a, b) => (a.id === focus) - (b.id === focus) || a.r - b.r);
    const occupied = [];
    for (const item of order) {
      const node = item.node;
      const { x, y } = plotted.get(item.id);
      if (x < -40 || y < -40 || x > width + 40 || y > height + 40) continue;
      const lit = item.id === focus || item.id === selected;
      const near = lit || this.neighbors.has(item.id);
      const color = colors.get(item.id) || theme.ink;
      const r = item.r * scale * (item.id === this.hover ? 1.15 : 1);
      occupied.push({ left: x - r - 2, right: x + r + 2, top: y - r - 2, bottom: y + r + 2 });
      const dim = matches ? (matches.has(item.id) ? 1 : .18) : near ? 1 : 1 - fade * .66;
      g.globalAlpha = dim;
      if (lit) {
        g.fillStyle = color + '38'; g.beginPath(); g.arc(x, y, r + 6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = color;
      g.beginPath();
      if (node.kind === 'folder') g.roundRect(x - r, y - r, r * 2, r * 2, r * .4);
      else g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (node.kind === 'folder') {
        g.globalAlpha = dim * .8; g.strokeStyle = theme.bg; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x - r * .45, y - r * .1); g.lineTo(x + r * .45, y - r * .1); g.stroke();
      } else if (node.bookmarked && node.kind !== 'bookmark') {
        // A ring marks sites that are also in the bookmark library.
        g.globalAlpha = dim * .85; g.strokeStyle = color; g.lineWidth = 1.3;
        g.beginPath(); g.arc(x, y, r + 2.8 * scale, 0, Math.PI * 2); g.stroke();
      }
      const size = node.kind === 'folder' ? 1 : node.size || 0;
      const shown = clamp01((this.camera.zoom * (.75 + size * .8) - p.textFade) / .3);
      const alpha = lit || (near && fade > .3) || (matches && matches.has(item.id)) || nodes.length <= 12 ? dim : shown * dim * (1 - fade * .5);
      if (alpha > .02) labels.push({ text: node.title.slice(0, 30), x, y,
        offsets: [[0, r + 15], [0, -r - 6], [0, r + 27]], alpha, priority: lit ? 3 : 1 });
    }
    this.placeLabels(g, labels, occupied);
    g.globalAlpha = 1;
  }
}
