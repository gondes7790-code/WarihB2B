// Shared helpers for the WarihKarya admin. Vanilla ES modules, no build step.
// Every value from the API is inserted as TEXT. The only innerHTML uses are (1) static icon paths below and (2) the Markdown preview,
// which comes from worker/md.ts: it escapes everything first, so stored content cannot inject markup.
// Security does not depend on this code: every /api/admin/* call is re-checked in the Worker (Access JWT, ADMIN_EMAIL, Origin).
export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
export const $ = (sel, root = document) => root.querySelector(sel);
export const TODAY = new Date().toISOString().slice(0, 10);

// ---------- icons (static constants only) ----------
const P = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  scale: '<path d="M12 3v18M5 21h14M7 7h10"/><path d="m7 7-4 8a4 4 0 0 0 8 0zM17 7l-4 8a4 4 0 0 0 8 0z"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><path d="M7 7h.01"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4M5 17v4M7 19H3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z"/><path d="M12 9v4M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>', check: '<path d="m5 12 5 5 9-10"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', check2: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
};
export const icon = (n, s = 18) => { const w = h('span', { class: 'ic', 'aria-hidden': 'true' }); w.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || P.dash}</svg>`; return w; };
export const logo = (size = 30) => { const w = h('span', { class: 'logo', 'aria-hidden': 'true' }); w.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#0a0f1c"/><g transform="translate(14 14) scale(.3)"><path d="M0 0H66C66 36 46 54 28 68V120H0Z" fill="#fff"/><path d="M38 120V74C56 62 76 40 76 0H120V120Z" fill="#38bdf8"/></g></svg>`; return w; };
export const loader = (label = 'Loading') => h('div', { class: 'loader', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'orbit' }, h('i'), h('i', { class: 'b' }), logo(46)), h('div', { class: 'ltxt' }, label, h('i', {}, '.'), h('i', {}, '.'), h('i', {}, '.')));

// ---------- API ----------
const MSG = { duplicate_slug: 'That slug is already used. Choose another one.', in_use: 'It is still in use.', rate_limited: 'Too many requests. Try again in a minute.', storage_not_configured: 'Image storage (R2) is not configured on this environment.', too_large: 'The file is larger than 5 MB.', unsupported_type: 'Use a PNG, JPEG or WebP image.', not_publishable: 'It is not ready to publish.', invalid_transition: 'That status change is not allowed.' };
let onExpire = () => {}; export const setOnExpire = (f) => { onExpire = f; };
export async function api(method, path, body, headers = {}) {
  const opt = { method, credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'XMLHttpRequest', ...headers } };
  if (body !== undefined && !(body instanceof ArrayBuffer) && !(body instanceof Blob)) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); } else if (body) opt.body = body;
  const r = await fetch('/api/admin/' + path, opt);
  if (r.status === 401) { onExpire(); throw new Error('Your Cloudflare Access session ended. Reload the page to sign in again.'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data.details && data.details.join('; ')) || data.detail || MSG[data.error] || data.error || `HTTP ${r.status}`);
  return data;
}

// ---------- messages ----------
let msgTimer = 0;
export const say = (text, bad = false) => {
  const box = document.getElementById('msg'); clearTimeout(msgTimer); if (!box) return;
  box.replaceChildren(text ? h('p', { class: bad ? 'bad' : 'ok', role: bad ? 'alert' : 'status' }, h('span', {}, text), h('button', { type: 'button', class: 'x', 'aria-label': 'Dismiss', onclick: () => box.replaceChildren() }, '\u00d7')) : '');
  if (text && !bad) msgTimer = setTimeout(() => box.replaceChildren(), 6000);
};
/** Wraps an event handler: clears the message area, runs it, shows any error. */
export const guard = (fn) => async (...a) => { try { say(''); await fn(...a); } catch (e) { say(e.message, true); } };

// ---------- unsaved-changes guard (used by the editors) ----------
export const dirty = { on: false };
export const nav = { current: location.hash }; // last accepted hash; editors update it after history.replaceState
export const confirmLeave = () => !dirty.on || confirm('You have unsaved changes. Leave this page?');

// ---------- form helpers ----------
export const f = (label, el, hint) => h('label', { class: 'fld' }, h('span', { class: 'lbl' }, label), el, hint ? h('small', { class: 'dim' }, hint) : null);
export const inp = (name, value = '', type = 'text', extra = {}) => h('input', { name, type, value: value ?? '', ...extra });
export const area = (name, value = '', rows = 4, extra = {}) => { const t = h('textarea', { name, rows, ...extra }); t.value = value ?? ''; return t; };
export const sel = (name, opts, cur) => { const s = h('select', { name }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = cur ?? ''; return s; };
export const read = (form) => Object.fromEntries([...form.elements].filter((e) => e.name && e.type !== 'file' && e.type !== 'checkbox').map((e) => [e.name, e.value]));
/** Adds a live "n/max" counter under a text control. Returns the wrapper label. */
export function counted(label, el, max, ideal) {
  const c = h('small', { class: 'dim' }); const upd = () => { const n = el.value.length; c.textContent = `${n}/${max}${ideal ? ` \u00b7 ideal ${ideal}` : ''}`; c.className = n > max ? 'bad-t' : 'dim'; };
  el.addEventListener('input', upd); upd(); return h('label', { class: 'fld' }, h('span', { class: 'lbl' }, label), el, c);
}
export const status = (s) => h('span', { class: 'tag pill ' + s }, String(s).replace('_', ' '));
export const copyText = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } };

// ---------- modal ----------
export function modal(title, content, { wide = false } = {}) {
  const prev = document.activeElement; let off = () => {};
  const close = () => { off(); wrap.remove(); prev?.focus?.(); };
  const wrap = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'shade', onclick: close }),
    h('div', { class: 'sheet' + (wide ? ' wide' : '') }, h('div', { class: 'sh-h' }, h('h3', {}, title), h('button', { type: 'button', class: 'g', 'aria-label': 'Close', onclick: close }, '\u00d7')), content));
  const k = (e) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); off = () => removeEventListener('keydown', k);
  document.body.append(wrap); wrap.querySelector('input,textarea,select,button.g')?.focus(); return { close };
}

// ---------- formatting ----------
export const fmtDate = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d); };
export const fmtDateTime = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d); };
export const timeAgo = (iso) => { const t = +new Date(iso); if (Number.isNaN(t)) return ''; const s = Math.max(0, Math.round((Date.now() - t) / 1000)); if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`; return fmtDate(iso); };
export const fmtBytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');
export const PILLAR_NAME = { 'software-reviews': 'Software Reviews', 'cost-guides': 'Cost Guides', 'templates-tools': 'Templates & Tools', industries: 'Industries' };
export const ACTION = { 'article.create': 'Created article', 'article.update': 'Edited article', 'article.delete': 'Deleted article', 'article.status.draft': 'Moved article to draft', 'article.status.in_review': 'Sent article to review', 'article.status.published': 'Published article', 'media.upload': 'Uploaded image', 'media.update': 'Edited image', 'media.delete': 'Deleted image' };
export const actionText = (a) => ACTION[a] || a.replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase());

// ---------- image compression before upload (WebP, longest side <= 1920 px; EXIF/GPS dropped) ----------
export async function compressImage(file) {
  if (!/^image\/(png|jpeg)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file); const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= 150 * 1024) { bmp.close(); return file; }
    const w = Math.max(1, Math.round(bmp.width * scale)); const ht = Math.max(1, Math.round(bmp.height * scale)); const c = document.createElement('canvas'); c.width = w; c.height = ht;
    const g = c.getContext('2d'); if (!g) { bmp.close(); return file; } g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, ht); bmp.close();
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp' || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  } catch { return file; }
}
