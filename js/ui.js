// Small shared pieces: icons, rings, sheets, toasts.
import { later } from './core.js';
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
export const usd = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const icons = {
  home: svg('<path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15V15H9v5.5H4.500a1 1 0 0 1-1-1z"/>'),
  budget: svg('<path d="M12 3.500a8.500 8.500 0 1 0 8.500 8.500"/><path d="M12 8a4 4 0 1 0 4 4"/>'),
  grid: svg('<rect x="4" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.800"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.800"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.800"/>'),
  goals: svg('<path d="M6 21V4"/><path d="M6 4.500h12l-2.500 4L18 12.500H6"/>'),
  log: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  left: svg('<path d="m14.500 5-7 7 7 7"/>'), right: svg('<path d="m9.500 5 7 7-7 7"/>'),
  grip: svg('<path d="M5 9h14M5 15h14"/>'),
};
export const chev = '<svg class="chev" viewBox="0 0 9 15" aria-hidden="true"><path d="m1.500 1.500 6 6-6 6"/></svg>';

export const ring = ({ level, fill }, inner, cls = '') =>
  `<div class="ring ${level} ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/>${level === 'track' || !fill ? '' : `<circle class="fill" cx="50" cy="50" r="43" pathLength="100" stroke-dashoffset="${100 - fill * 100}"/>`}</svg><span>${inner}</span></div>`;

/* ---------- sheets ---------- */
export const sheets = [];
export const topSheet = () => sheets.at(-1);

// Keeps the big amount centred by making its box as wide as its text.
const fitAmount = box => box.querySelectorAll('.amount input').forEach(f => { f.style.width = `calc(${Math.max(1, (f.value || f.placeholder).length)} * .6em + 12px)`; });

// Fields with data-bind="name" write straight into sheet.draft.name.
export function openSheet({ title, body, draft = {}, save, saveLabel = 'Save', closeLabel, onInput, acts = {}, tall }) {
  const el = document.createElement('dialog');
  el.className = 'sheet' + (tall ? ' tall' : '');
  el.setAttribute('aria-label', title);
  el.innerHTML = `<header><button data-act="closeSheet">${closeLabel || (save ? 'Cancel' : 'Close')}</button><h2>${esc(title)}</h2>${save ? `<button data-act="saveSheet">${esc(saveLabel)}</button>` : '<span></span>'}</header><div class="sheet-body"></div>`;
  const box = el.querySelector('.sheet-body');
  const s = {
    el, draft, acts, error: '',
    refresh() { const y = box.scrollTop; box.innerHTML = body(draft, s); box.scrollTop = y; fitAmount(box); },
    fail(message) { s.error = message; s.refresh(); box.querySelector('.err')?.scrollIntoView({ block: 'center' }); },
    close() {
      const i = sheets.indexOf(s); if (i < 0) return;
      sheets.splice(i, 1); el.classList.add('closing'); s.onClose?.();
      later(() => { el.close(); el.remove(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170);
    },
    save: () => save?.(draft, s),
  };
  el.addEventListener('cancel', e => { e.preventDefault(); s.close(); });
  el.addEventListener('click', e => { if (e.target === el) s.close(); });
  el.addEventListener('input', e => {
    const f = e.target, key = f.dataset.bind; if (!key) return;
    const path = key.split('.'), last = path.pop();
    const target = path.reduce((o, k) => o[k], draft);
    target[last] = f.type === 'checkbox' ? f.checked : f.value;
    onInput?.(key, draft, s, f);
    fitAmount(box);
    if (f.dataset.redraw !== undefined) s.refresh();
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && save && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); s.save(); } });
  s.refresh();
  document.body.append(el); sheets.push(s); el.showModal();
  const first = box.querySelector('[data-focus]');
  if (first) first.focus(); else { el.tabIndex = -1; el.focus({ preventScroll: true }); el.style.outline = 'none'; }
  return s;
}

export const confirmSheet = (title, message, label, danger) => new Promise(done => {
  let answer = false;
  const s = openSheet({
    title, closeLabel: 'Cancel',
    body: () => `<p class="card">${esc(message)}</p><button class="btn ${danger ? 'danger card' : ''}" data-act="yes">${esc(label)}</button>`,
    acts: { yes: () => { answer = true; s.close(); } },
  });
  s.onClose = () => done(answer);
});

export function toast(message, action, run) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(message)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  t.querySelector('button')?.addEventListener('click', () => { t.remove(); run(); });
  (topSheet()?.el || document.body).append(t);
  later(() => t.remove(), action ? 6000 : 3000);
}

/* ---------- files ---------- */
export const pickFile = accept => new Promise(done => {
  const i = document.createElement('input');
  i.type = 'file'; if (accept) i.accept = accept; i.hidden = true;
  i.onchange = () => { done(i.files[0] || null); i.remove(); };
  i.oncancel = () => { done(null); i.remove(); };
  document.body.append(i); i.click();
});

// Choose a file, or paste its text. use(text, sheet) throws an Error to show a message.
export function importSheet({ title, hint, placeholder, read, use }) {
  const run = async (sh, get) => {
    sh.error = '';
    try { await use(await get(), sh); } catch (e) { sh.fail(e.message || "That couldn't be read. Try pasting the text instead."); }
  };
  openSheet({
    title, draft: { text: '' },
    body: (d, sh) => `<p class="hint" style="margin-top:0">${esc(hint)}</p>${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
      <button class="btn" data-act="choose">Choose a file</button>
      <div class="section"><h3>Or paste the text</h3></div>
      <textarea style="background:var(--card);min-height:120px;margin-bottom:12px" data-bind="text" aria-label="Paste text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}">${esc(d.text)}</textarea>
      <button class="btn quiet" data-act="paste">Use pasted text</button>`,
    acts: {
      choose: async (_, sh) => { const f = await pickFile(); if (f) await run(sh, () => read(f)); },
      paste: (_, sh) => run(sh, () => { if (!sh.draft.text.trim()) throw new Error('Paste the text into the box first.'); return sh.draft.text; }),
    },
  });
}

export async function shareFiles(files, title) {
  const list = files.map(f => new File([f.text], f.name, { type: f.type }));
  if (navigator.canShare?.({ files: list })) {
    try { await navigator.share({ files: list, title }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  for (const f of list) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove();
    later(() => URL.revokeObjectURL(a.href), 30000);
  }
  return true;
}

export const shrinkPhoto = async file => {
  const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
  const k = Math.min(1, 480 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
  return c.toDataURL('image/jpeg', .8);
};
