import * as store from './store.js';
import { STORE_TYPES, TYPE_FOR } from './data.js';
import * as E from './engine.js';
import { learnStore } from './importer.js';
import { money, monthName } from './exporter.js';
import { nearby, FRESH } from './near.js';
import { esc, num, usd, icons, chev, ring, openSheet, topSheet, sheets, toast } from './ui.js';
import { app, actions, later } from './core.js';
import { goalsView, dragGoals } from './goals.js';
import './settings.js';
import './import-screen.js';

const view = document.querySelector('#view'), tabs = document.querySelector('#tabs');
const ui = { tab: 'home', month: E.monthOf(E.today()), ask: '', abroad: false, search: '', showHidden: false, near: null, nearPick: 0, nearAt: 0 };
let day = E.today();
const S = () => app.state;

/* ---------- shared bits ---------- */
export const plastic = (card, small) => `<span class="plastic ${small ? 'sm' : ''}" style="--c:${esc(/^#[0-9a-f]{6}$/i.test(card?.color) ? card.color : '#555')}" aria-hidden="true"></span>`;
const option = (value, label, chosen) => `<option value="${esc(value)}" ${value === chosen ? 'selected' : ''}>${esc(label)}</option>`;
export const typeOptions = chosen => STORE_TYPES.map(t => option(t.id, t.name, chosen)).join('');
export const budgetOptions = chosen => option('', 'Choose…', chosen || '') + S().budgets.filter(b => !b.archived || b.id === chosen).map(b => option(b.id, `${b.emoji} ${b.name}`, chosen)).join('');
export const cardOptions = chosen => S().cards.map(c => option(c.id, c.short, chosen)).join('');
// "Sapphire: 5x points", then "$100 → 500 points" when there's an amount.
const earns = (r, amount) => `<p class="soft">${esc(E.cardLine(r))}</p>${amount > 0 ? `<p class="num"><strong>${esc(E.amountLine(r, amount))}</strong></p>` : ''}`;
const logData = (rec, r, budget) => esc(JSON.stringify({ type: rec.ctx.type, merchant: rec.ctx.merchant || '', card: r.card.id, abroad: !!rec.ctx.abroad, budget: budget || '', amount: rec.ctx.amount || '' }));

function recCard(rec, { known = true, budget } = {}) {
  const b = rec.best;
  if (!b) return '<p>No card to suggest. Add one in Settings.</p>';
  return `<div class="stack">
    <div class="pick">${plastic(b.card)}<div><p class="pick-name">Use ${esc(b.card.short)}</p>${earns(b, rec.ctx.amount)}</div></div>
    ${rec.normally ? `<p class="small soft">${esc(rec.normally)}</p>` : ''}
    ${rec.notes.map(n => `<p class="small near-text">${esc(n)}</p>`).join('')}
    ${rec.runnerUp ? `<p class="small">Next best: ${esc(E.shortLine(rec.runnerUp, rec.ctx.amount))}</p>` : ''}
    ${rec.further ? `<p class="small soft">${esc(rec.further)}</p>` : ''}
    ${rec.blocked.map(x => `<p class="small soft">Skipped ${esc(x.card.short)}: ${esc(x.blocked)}.</p>`).join('')}
    ${rec.tips.map(t => `<p class="tip">💡 ${esc(t)}</p>`).join('')}
    <button class="btn ${known ? '' : 'quiet'}" data-act="log" data-log="${logData(rec, b, budget)}">Log this purchase</button></div>`;
}

export function answerHtml(a) {
  if (!a) return '';
  if (a.places.length === 1) {
    const only = a.places[0].rec;
    return `<div class="fade stack">${a.known ? `<p class="soft small">${esc(a.title)}</p>` : `<p class="small">I don't know “${esc(a.title)}” yet. For most things:</p>`}${recCard(only, { known: a.known, budget: a.budget })}
      ${a.known ? '' : `<p class="small soft">Or pick what it is:</p><div class="chips">${STORE_TYPES.filter(t => t.grid && t.id !== 'other').map(t => `<button class="chip" data-act="category" data-id="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>`}</div>`;
  }
  const best = Math.max(...a.places.map(p => p.rec.best?.value || 0));
  const tips = [...new Set(a.places.flatMap(p => p.rec.tips))], notes = [...new Set(a.places.flatMap(p => p.rec.notes))];
  return `<div class="fade stack"><p class="soft small">Where are you buying it? Tap to log.</p>
    <div class="list" style="margin:0 -16px;border-radius:0">${a.places.filter(p => p.rec.best).map(p => { const r = p.rec.best; return `<button class="item" data-act="log" data-log="${logData(p.rec, r, a.budget)}">${plastic(r.card, true)}<span class="grow"><strong>${esc(E.shortLine({ ...r, bonus: false }, p.rec.ctx.amount))}</strong>${best > 0 && r.value === best && a.places.some(x => (x.rec.best?.value || 0) < best) ? ' <span class="tag ok">Best pick</span>' : ''}<br><span class="small soft">${esc(p.label)}</span></span>${chev}</button>`; }).join('')}</div>
    ${a.places.find(p => p.rec.normally) ? '<p class="small soft">Bonus Mode is on, so Sapphire comes first. It counts toward the 75,000-point bonus.</p>' : ''}
    ${notes.map(n => `<p class="small near-text">${esc(n)}</p>`).join('')}${tips.map(t => `<p class="tip">💡 ${esc(t)}</p>`).join('')}</div>`;
}

/* ---------- Home ---------- */
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const isPhone = /iPhone|iPad/.test(navigator.userAgent);

function nearHtml() {
  const list = ui.near; if (!list?.length) return '';
  const p = list[ui.nearPick] || list[0];
  const rec = E.recommend({ type: p.type, merchant: p.name, date: E.today() }, S()), b = rec.best;
  if (!b) return '';
  return `<section class="card stack fade" aria-label="Near you"><h2>Are you at ${esc(p.name)}?</h2>
    <div class="pick">${plastic(b.card)}<div><p class="pick-name">Use ${esc(b.card.short)}</p>${earns(b)}</div></div>
    ${rec.normally ? `<p class="small soft">${esc(rec.normally)}</p>` : ''}${rec.notes.map(n => `<p class="small near-text">${esc(n)}</p>`).join('')}
    <button class="btn quiet" data-act="log" data-log="${logData(rec, b)}">Yes, log a purchase</button>
    ${list.length > 1 ? `<div class="chips">${list.map((x, i) => (i === ui.nearPick ? '' : `<button class="chip" data-act="nearPick" data-i="${i}">${esc(x.name)}</button>`)).join('')}</div>` : ''}
    <p class="tiny soft">Places © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p></section>`;
}

const askHtml = () => (ui.ask.trim() ? `${answerHtml(E.ask(ui.ask, S(), { abroad: ui.abroad }))}<label class="item" style="padding:8px 0 0"><span class="grow small">Buying outside the US</span><input type="checkbox" class="sw" data-abroad ${ui.abroad ? 'checked' : ''}></label>` : '');

function homeView() {
  const s = S(), notice = E.quarterNotice(s), fresh = !s.purchases.length && !s.budgets.some(b => E.limitIn(b, ui.month) != null);
  return `<div class="top"><h1>Spending &amp; Points</h1><button class="icon-btn" data-act="settings" aria-label="Settings">${icons.gear}</button></div>
    ${isPhone && !standalone ? '<div class="notice"><span>📲</span><span><strong>Add this to your home screen first</strong><br><span class="small soft">Tap Share, then Add to Home Screen. Then open it from there: that copy keeps its own data.</span></span></div>'
      : fresh ? `<button class="notice" data-act="importFile"><span>📄</span><span><strong>Load your settings file</strong><br><span class="small soft">Adds your cards, limits and stores.</span></span>${chev}</button>` : ''}
    ${notice ? `<button class="notice" data-act="quarters"><span>🗓️</span><span>${esc(notice)}</span>${chev}</button>` : ''}
    <div id="near">${nearHtml()}</div>
    <section class="card"><h2 id="ask-title" style="margin-bottom:12px">I want to buy…</h2>
      <input class="big-input" id="ask" type="search" enterkeyhint="done" autocomplete="off" autocorrect="off" aria-labelledby="ask-title" placeholder="Ski boots, gas $40" value="${esc(ui.ask)}">
      <div id="answer" aria-live="polite">${askHtml()}</div></section>
    ${s.cards.some(c => c.id === s.bonusCard) ? `<div class="list"><label class="item" style="min-height:68px"><span class="grow"><strong>Sapphire Bonus Mode</strong><br><span class="small soft">${s.bonusMode ? `On. ${esc(E.welcomeText(s))}.` : 'Off. Showing the card with the most points.'}</span></span><input type="checkbox" class="sw" data-bonus ${s.bonusMode ? 'checked' : ''}></label></div>` : ''}${s.cards.some(c => c.id === 'sapphire') ? `<div class="list"><button class="item" data-act="benefits"><span class="grow">Sapphire benefits</span>${chev}</button></div>` : ''}${fab}`;
}
const fab = `<button class="fab" data-act="log">${icons.plus} Log</button>`;

// One location check each time the app opens, and never again until the next open.
async function lookNearby() {
  if (ui.nearAt || !S().nearby || document.hidden) return;
  ui.nearAt = Date.now();
  try { ui.near = await nearby(S()); } catch { ui.near = null; } // no location: stay quiet
  ui.nearPick = 0; drawNear();
}
const drawNear = () => { const box = document.querySelector('#near'); if (box) box.innerHTML = nearHtml(); };

/* ---------- Budget ---------- */
function budgetView() {
  const s = S(), list = E.rings(s, ui.month), loose = E.uncategorized(s, ui.month).filter(E.countsToBudget);
  const total = E.sum([...list.map(r => r.spent), ...loose.map(p => p.amount)]), now = E.monthOf(E.today());
  return `<div class="top"><h1>Budget</h1><p class="num" style="text-align:right"><strong>${usd(Math.max(0, total))}</strong><br><span class="small soft">spent</span></p></div>
    <div class="month"><button class="icon-btn" data-act="month" data-n="-1" aria-label="Month before">${icons.left}</button><strong>${monthName(ui.month)}</strong><button class="icon-btn" data-act="month" data-n="1" aria-label="Month after" ${ui.month >= now ? 'disabled' : ''}>${icons.right}</button></div>
    ${loose.length ? `<button class="notice" data-act="needs"><span>🏷️</span><span>${loose.length} purchase${loose.length > 1 ? 's need' : ' needs'} a category</span>${chev}</button>` : ''}
    <div class="rings">${list.map(r => `<button class="ring-card" data-act="ring" data-id="${esc(r.budget.id)}">${ring(r, esc(r.budget.emoji))}<h3>${esc(r.budget.name)}</h3>${amountLine(r)}</button>`).join('')}</div>`;
}
const amountLine = r => `<p class="num small"><strong>${usd(Math.max(0, r.spent))}</strong>${r.limit == null ? ' <span class="soft">so far</span>' : ` <span class="soft">/ ${usd(r.limit)}</span>`}</p>
  ${r.level === 'over' ? `<p class="tiny over-text">Over by ${usd(E.cents(r.spent - r.limit))}</p>` : r.level === 'near' ? `<p class="tiny near-text">${usd(E.cents(r.limit - r.spent))} left</p>` : r.budget.soft ? '<p class="tiny soft">Guide only</p>' : ''}`;

actions.ring = ({ id }) => {
  const month = ui.month;
  openSheet({
    title: S().budgets.find(b => b.id === id).name, tall: true,
    body: () => {
      const s = S(), b = s.budgets.find(x => x.id === id), spent = E.spentIn(s, id, month), limit = E.limitIn(b, month);
      const r = { budget: b, spent, limit, ...E.ringStatus(spent, limit, b.soft) }, list = E.inMonth(s, month).filter(p => p.budget === id && !E.isHidden(p)).sort(newest), back = E.refundedIn(s, id, month);
      return `<div style="text-align:center;margin-bottom:16px">${ring(r, esc(b.emoji), 'lg')}<div style="font-size:20px">${amountLine(r)}</div><p class="small soft">${monthName(month)}${back ? ` · after ${usd(back)} in refunds` : ''}</p></div>
        ${month === E.monthOf(E.today()) ? `<button class="btn quiet" style="margin-bottom:16px" data-act="editLimit" data-id="${esc(id)}">Edit limit</button>` : ''}
        ${list.length ? `<div class="list">${list.map(p => purchaseRow(p, false)).join('')}</div>` : '<p class="empty">No purchases here this month.</p>'}`;
    },
  });
};

actions.editLimit = ({ id }) => {
  const s = S(), b = s.budgets.find(x => x.id === id), month = E.monthOf(E.today()), now = E.limitIn(b, month);
  const tip = E.suggestLimit(s, id);
  const total = d => (d.items.length && d.scope === 'ongoing' ? E.itemsTotal(d.items.map(i => ({ ...i, amount: num(i.amount) || 0 }))) : num(d.amount));
  openSheet({
    title: 'Edit limit', tall: true,
    draft: { amount: now ?? '', none: now == null, items: structuredClone(b.items), scope: 'ongoing', reason: '' },
    body: (d, sh) => {
      const locked = d.items.length && d.scope === 'ongoing';
      return `<p class="soft" style="text-align:center">${esc(b.emoji)} ${esc(b.name)} · now ${now == null ? 'no limit' : usd(now)}</p>
      ${d.none ? '' : `<div class="amount"><span>$</span>${locked ? `<span class="num" data-total>${(total(d) || 0).toFixed(2)}</span>` : `<input inputmode="decimal" data-bind="amount" aria-label="Monthly limit" value="${esc(d.amount)}" placeholder="0">`}</div>
      ${locked ? '<p class="hint" style="text-align:center">The limit is the sum of the items below.</p>' : `<div class="chips" style="justify-content:center;margin-bottom:16px">${[-25, -10, -5, 5, 10, 25].map(n => `<button class="chip num" style="padding:8px 11px" data-act="step" data-n="${n}">${n < 0 ? '−' : '+'}$${Math.abs(n)}</button>`).join('')}</div>`}`}
      ${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
      <div class="list"><div class="item"><label for="why">Reason</label><input id="why" data-bind="reason" placeholder="Why it changed" value="${esc(d.reason)}"></div>
        <div class="item"><label for="scope">Applies to</label><select id="scope" data-bind="scope" data-redraw>${option('ongoing', 'From now on', d.scope)}${option('month', 'This month only', d.scope)}</select></div>
        <label class="item"><span class="grow">Track only, no limit</span><input type="checkbox" class="sw" data-bind="none" data-redraw ${d.none ? 'checked' : ''}></label></div>
      ${tip ? `<div class="card stack"><p>You've spent <strong>${usd(tip.average)}</strong> a month here over the last ${tip.months === 1 ? 'full month' : `${tip.months} full months`}.</p>${locked ? '' : `<button class="btn quiet" data-act="useTip">Use ${usd(tip.average)}</button>`}</div>` : ''}
      ${d.scope === 'ongoing' && !d.none ? `<div class="section"><h3>Items</h3><span class="small soft">Optional</span></div><div class="list">
        ${d.items.map((i, n) => `<div class="item"><input style="text-align:left" data-bind="items.${n}.name" aria-label="Item name" placeholder="Name" value="${esc(i.name)}"><input style="flex:0 0 76px" inputmode="decimal" data-bind="items.${n}.amount" aria-label="Item amount" placeholder="$0" value="${esc(i.amount)}"><select style="flex:0 0 74px" data-bind="items.${n}.per" aria-label="How often">${option('month', '/month', i.per)}${option('year', '/year', i.per)}</select><button class="icon-btn over-text" style="margin-right:-12px" data-act="dropItem" data-n="${n}" aria-label="Remove ${esc(i.name)}">✕</button></div>`).join('')}
        <button class="item" style="color:var(--blue)" data-act="addItem">Add an item</button></div>` : ''}`;
    },
    onInput: (k, d, sh) => { if (k.startsWith('items')) { const t = sh.el.querySelector('[data-total]'); if (t) t.textContent = (total(d) || 0).toFixed(2); } },
    acts: {
      step: ({ n }, sh) => { sh.draft.amount = Math.max(0, E.cents((num(sh.draft.amount) || 0) + +n)); sh.refresh(); },
      useTip: (_, sh) => { sh.draft.amount = tip.average; sh.draft.none = false; sh.refresh(); },
      addItem: (_, sh) => { sh.draft.items.push({ id: E.uid(), name: '', amount: '', per: 'month' }); sh.refresh(); [...sh.el.querySelectorAll('[aria-label="Item name"]')].at(-1).focus(); },
      dropItem: ({ n }, sh) => { sh.draft.items.splice(+n, 1); if (!sh.draft.items.length) sh.draft.amount = now ?? ''; sh.refresh(); },
    },
    save: (d, sh) => {
      const amount = d.none ? null : total(d);
      if (!d.none && amount == null) return sh.fail('Enter a limit.');
      if (!E.norm(d.reason)) return sh.fail('Add a short reason, so you can see later why it changed.');
      const items = d.scope === 'ongoing' ? d.items.filter(i => i.name.trim() || num(i.amount)).map(i => ({ ...i, amount: num(i.amount) || 0 })) : null;
      E.changeLimit(S(), id, { amount, reason: d.reason, scope: d.scope, items: d.none ? [] : items });
      sh.close(); app.commit(); toast('Limit updated');
    },
  });
};

/* ---------- Categories ---------- */
const tile = t => `<button class="tile" data-act="category" data-id="${t.id}"><span aria-hidden="true">${t.emoji}</span>${esc(t.name)}</button>`;
const categoriesView = () => `<div class="top"><h1>Categories</h1></div><div class="tiles">${STORE_TYPES.filter(t => t.grid).map(tile).join('')}</div>
  <div class="section"><h2>More</h2></div><div class="tiles">${STORE_TYPES.filter(t => !t.grid).map(tile).join('')}</div>`;

actions.category = ({ id }) => {
  const t = E.typeOf(id), rec = d => recCard(E.recommend({ type: id, date: E.today(), abroad: d.abroad, amount: num(d.amount) || 0 }, S()));
  openSheet({
    title: t.name, draft: { abroad: ui.tab === 'home' && ui.abroad, amount: '' },
    body: d => `<div class="card" data-rec>${rec(d)}</div>
      <div class="list"><div class="item"><label for="c-amount">Amount</label><input id="c-amount" inputmode="decimal" autocomplete="off" data-bind="amount" placeholder="Optional" value="${esc(d.amount)}"></div><label class="item"><span class="grow">Outside the US</span><input type="checkbox" class="sw" data-bind="abroad" ${d.abroad ? 'checked' : ''}></label></div>`,
    onInput: (k, d, sh) => { sh.el.querySelector('[data-rec]').innerHTML = rec(d); },
  });
};

/* ---------- Log ---------- */
const newest = (a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id));
const dayName = d => (d === E.today() ? 'Today' : E.dayGap(d, E.today()) === 1 ? 'Yesterday' : E.toDate(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(d.slice(0, 4) === E.today().slice(0, 4) ? {} : { year: 'numeric' }) }));
function purchaseRow(p, swipe = true) {
  const s = S(), b = s.budgets.find(x => x.id === p.budget), c = E.cardOf(s, p.card);
  const row = `<button class="item" data-act="edit" data-id="${esc(p.id)}"><span style="font-size:22px" aria-hidden="true">${b ? esc(b.emoji) : '🏷️'}</span><span class="grow"><span>${esc(p.merchant || p.note || b?.name || 'Purchase')}</span><br><span class="small soft">${swipe ? '' : `${dayName(p.date)} · `}${esc(c?.short || 'Unknown card')}</span> ${b ? '' : '<span class="tag warn">Needs category</span>'} ${p.reimbursed ? '<span class="tag">Reimbursed</span>' : ''} ${p.business ? '<span class="tag">Business</span>' : ''} ${p.amount < 0 ? '<span class="tag ok">Refund</span>' : ''}</span><span class="end num">${money(Math.abs(p.amount))}</span></button>`;
  return swipe ? `<div class="swipe"><button class="del" data-act="delete" data-id="${esc(p.id)}" tabindex="-1">Delete</button>${row}</div>` : row;
}
function logList() {
  const s = S(), q = E.norm(ui.search);
  const list = s.purchases.filter(p => !q || E.norm([p.merchant, p.note, p.amount.toFixed(2), s.budgets.find(b => b.id === p.budget)?.name, E.cardOf(s, p.card)?.name, p.business ? 'business' : '', p.reimbursed ? 'reimbursed' : '', p.amount < 0 ? 'refund' : ''].join(' ')).includes(q)).filter(p => q || ui.showHidden || !E.isHidden(p)).sort(newest);
  // Searching looks through everything, so hidden ones can still be found.
  const hidden = q ? 0 : s.purchases.filter(E.isHidden).length;
  const more = hidden ? `<button class="btn quiet" style="margin-bottom:16px" data-act="showHidden">${ui.showHidden ? 'Hide refunds and reimbursed' : `Show ${hidden} hidden`}</button>${ui.showHidden ? '' : '<p class="hint" style="text-align:center">Refunds and reimbursed purchases</p>'}` : '';
  if (!list.length && hidden) return `<p class="empty">Everything here is a refund or reimbursed.</p>${more}`;
  if (!list.length) return q ? '<p class="empty">Nothing matches that search.</p>' : '<div class="empty"><h2>No purchases yet</h2><p>Tap Log to add one, or Import to bring in a bank file.</p></div>';
  const days = Map.groupBy ? Map.groupBy(list.slice(0, 400), p => p.date) : list.slice(0, 400).reduce((m, p) => m.set(p.date, [...(m.get(p.date) || []), p]), new Map());
  return [...days].map(([d, ps]) => `<div class="section"><h3>${dayName(d)}</h3><span class="small soft num">${ps.some(p => !E.isHidden(p)) ? money(E.sum(ps.filter(p => !E.isHidden(p)).map(p => p.amount))) : ''}</span></div><div class="list">${ps.map(p => purchaseRow(p)).join('')}</div>`).join('')
    + (list.length > 400 ? '<p class="empty">Showing the newest 400. Search to find older ones.</p>' : '') + more;
}
function logView() {
  const loose = E.uncategorized(S());
  return `<div class="top"><h1>Log</h1><button class="link" data-act="importBank">Import</button></div>
    <input class="big-input" style="background:var(--card);margin-bottom:16px" id="search" type="search" placeholder="Search" aria-label="Search purchases" value="${esc(ui.search)}">
    ${loose.length ? `<button class="notice" data-act="needs"><span>🏷️</span><span>${loose.length} purchase${loose.length > 1 ? 's need' : ' needs'} a category</span>${chev}</button>` : ''}
    <div id="log-list">${logList()}</div>${fab}`;
}

actions.edit = ({ id }) => entry(S().purchases.find(p => p.id === id));
actions.log = ({ log }) => entry(null, log ? JSON.parse(log) : {});

function entry(old, pre = {}) {
  const s = S();
  const touched = { type: !!old || !!pre.type, budget: !!old || !!pre.budget, card: !!old || !!pre.abroad };
  const refund = old?.amount < 0; // shown without its minus sign, and stays a refund when saved
  const start = old ? { ...old, amount: Math.abs(old.amount), budget: old.budget || '' } : {
    amount: pre.amount || '', merchant: pre.merchant || '', type: pre.type || 'other', date: E.today(), note: '', reimbursed: false, business: false,
    budget: pre.budget || (pre.type && E.budgetFor(pre.type, E.findStore(pre.merchant, s), s)) || '',
    card: pre.card || E.recommend({ type: 'other' }, s).best?.card.id || s.cards[0]?.id,
  };
  const set = (sh, key, value) => { sh.draft[key] = value; const f = sh.el.querySelector(`[data-bind="${key}"]`); if (f) f.value = value || ''; };
  const rePick = (d, sh) => { if (touched.card) return; const r = E.recommend({ type: d.type, merchant: d.merchant, date: d.date, amount: num(d.amount) }, S()).best; if (r) set(sh, 'card', r.card.id); };
  // What the chosen card earns, and the best other card.
  const earning = d => {
    const card = E.cardOf(S(), d.card); if (old || !card) return '';
    const ctx = { type: d.type, merchant: d.merchant, date: d.date || E.today(), amount: num(d.amount) || 0, abroad: pre.abroad };
    const rec = E.recommend(ctx, S()), next = rec.ranked.find(r => r.card.id !== card.id), first = rec.best?.card.id === card.id, mine = E.scoreCard(card, ctx, S());
    const why = first ? rec.further : E.goFurther(next, mine);
    return `<div class="stack" style="text-align:center;margin-bottom:16px">${earns(mine, ctx.amount)}${next ? `<p class="small soft">${first ? 'Next best' : 'Best'}: ${esc(E.shortLine(next, ctx.amount))}</p>` : ''}${why ? `<p class="small soft">${esc(why)}</p>` : ''}</div>`;
  };
  openSheet({
    title: refund ? 'Edit refund' : old ? 'Edit purchase' : 'Log a purchase', draft: start,
    body: (d, sh) => `<div class="amount"><span>$</span><input ${old ? '' : 'data-focus'} inputmode="decimal" enterkeyhint="done" autocomplete="off" data-bind="amount" aria-label="Amount" placeholder="0.00" value="${esc(d.amount)}"></div>
      ${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}<div data-earning>${earning(d)}</div>
      <div class="list">
        <div class="item"><label for="f-where">Where</label><input id="f-where" data-bind="merchant" autocomplete="off" placeholder="Optional" value="${esc(d.merchant)}"></div>
        <div class="item"><label for="f-budget">Category</label><select id="f-budget" data-bind="budget">${budgetOptions(d.budget)}</select></div>
        <div class="item"><label for="f-card">Card</label><select id="f-card" data-bind="card">${cardOptions(d.card)}</select></div>
        <div class="item"><label for="f-date">Date</label><input id="f-date" type="date" data-bind="date" value="${esc(d.date)}"></div>
        <div class="item"><label for="f-note">Note</label><input id="f-note" data-bind="note" placeholder="Optional" value="${esc(d.note)}"></div>
        <div class="item"><label for="f-type">Store type, for points</label><select id="f-type" data-bind="type">${typeOptions(d.type)}</select></div>
      </div>
      <div class="list">
        <label class="item"><span class="grow">Reimbursed<br><span class="small soft">Someone is paying me back. Not in my budget.</span></span><input type="checkbox" class="sw" data-bind="reimbursed" ${d.reimbursed ? 'checked' : ''}></label>
        <label class="item"><span class="grow">Business<br><span class="small soft">Goes in the year-end tax export.</span></span><input type="checkbox" class="sw" data-bind="business" ${d.business ? 'checked' : ''}></label>
      </div>
      ${old ? '<button class="btn danger card" data-act="deleteThis">Delete purchase</button>' : '<button class="btn" data-act="saveSheet">Save</button>'}`,
    onInput: (key, d, sh) => {
      if (['type', 'budget', 'card'].includes(key)) touched[key] = true;
      if (key === 'merchant' && !old) {
        const rule = E.findStore(d.merchant, S());
        if (rule) { if (!touched.type || pre.type) set(sh, 'type', rule.cat); if (!touched.budget) set(sh, 'budget', E.budgetFor(rule.cat, rule, S())); }
      }
      if (key === 'type' && !touched.budget) set(sh, 'budget', E.budgetFor(d.type, null, S()));
      if (key === 'budget' && !touched.type) set(sh, 'type', TYPE_FOR[d.budget] || 'other');
      if (key !== 'card' && key !== 'note' && key !== 'reimbursed' && key !== 'business') rePick(d, sh);
      sh.el.querySelector('[data-earning]').innerHTML = earning(d);
    },
    acts: { deleteThis: (_, sh) => { sh.close(); remove(old.id); } },
    save: (d, sh) => {
      const amount = num(d.amount);
      if (!amount) return sh.fail('Enter an amount.');
      if (!/^\d{4}-\d\d-\d\d$/.test(d.date)) return sh.fail('Pick a date.');
      const p = { ...d, amount: refund ? -amount : amount, merchant: d.merchant.trim(), note: d.note.trim(), budget: d.budget || null };
      if (old) {
        Object.assign(S().purchases.find(x => x.id === old.id), p);
        if (p.source === 'csv' && p.budget && (p.budget !== old.budget || p.type !== old.type)) learnStore(S(), p);
      } else S().purchases.push({ ...p, id: E.uid(), source: 'manual' });
      sh.close(); app.commit(); toast(old ? 'Saved' : `Logged ${usd(amount)}${p.budget ? '' : '. It still needs a category'}${p.reimbursed ? '. Hidden from your Log' : ''}`);
    },
  });
}

function remove(id) {
  const s = S(), i = s.purchases.findIndex(p => p.id === id); if (i < 0) return;
  const [p] = s.purchases.splice(i, 1);
  app.commit(); toast('Deleted', 'Undo', () => { s.purchases.push(p); app.commit(); });
}
actions.showHidden = () => { ui.showHidden = !ui.showHidden; document.querySelector('#log-list').innerHTML = logList(); };
actions.delete = ({ id }) => remove(id);

// One purchase at a time: tap a category, next one appears.
actions.needs = () => {
  const skipped = new Set();
  const next = () => E.uncategorized(S()).filter(p => !skipped.has(p.id)).sort(newest);
  openSheet({
    title: 'Needs category', tall: true,
    body: d => {
      const [p, ...rest] = next();
      if (!p) return '<div class="empty"><h2>All sorted</h2><p>Every purchase has a category.</p></div>';
      if (d.id !== p.id) { d.id = p.id; d.type = p.type; }
      return `<div class="card" style="text-align:center"><p class="pick-name">${esc(p.merchant || p.note || 'Purchase')}</p><p class="num">${money(Math.abs(p.amount))}${p.amount < 0 ? ' refund' : ''} · ${dayName(p.date)} · ${esc(E.cardOf(S(), p.card)?.short || '')}</p>${rest.length ? `<p class="small soft">${rest.length} more after this</p>` : ''}</div>
        <div class="chips" style="margin-bottom:16px">${S().budgets.filter(b => !b.archived).map(b => `<button class="chip" style="background:var(--card)" data-act="sort" data-id="${esc(b.id)}">${esc(b.emoji)} ${esc(b.name)}</button>`).join('')}</div>
        <div class="list"><div class="item"><label for="n-type">Store type, for points</label><select id="n-type" data-bind="type">${typeOptions(d.type)}</select></div></div>
        <button class="btn quiet" data-act="skip">Skip for now</button>`;
    },
    acts: {
      sort: ({ id }, sh) => {
        const p = S().purchases.find(x => x.id === sh.draft.id);
        p.budget = id;
        p.type = sh.draft.type === 'other' && TYPE_FOR[id] && TYPE_FOR[id] !== 'grocery' ? TYPE_FOR[id] : sh.draft.type;
        if (p.source === 'csv') {
          learnStore(S(), p);
          for (const x of S().purchases) if (!x.budget && !x.ask && x.merchant === p.merchant) { x.budget = p.budget; x.type = p.type; }
        }
        app.commit();
      },
      skip: (_, sh) => { skipped.add(sh.draft.id); sh.refresh(); },
    },
  });
};

/* ---------- drawing and events ---------- */
const views = { home: homeView, budget: budgetView, categories: categoriesView, goals: goalsView, log: logView };
const TABS = [['home', 'Home', 'home'], ['budget', 'Budget', 'budget'], ['categories', 'Categories', 'grid'], ['goals', 'Goals', 'goals'], ['log', 'Log', 'log']];
function render() {
  tabs.innerHTML = TABS.map(([id, name, icon]) => `<button data-act="tab" data-id="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${icons[icon]}<span>${name}</span></button>`).join('');
  view.innerHTML = views[ui.tab]();
}
app.render = render;
app.commit = () => {
  render(); sheets.forEach(s => s.refresh());
  return store.save(app.state).catch(() => toast("Couldn't save. Free up space on your phone and try again."));
};

actions.tab = ({ id }) => { ui.tab = id; if (id === 'budget') ui.month = E.monthOf(E.today()); render(); scrollTo(0, 0); };
actions.month = ({ n }) => { ui.month = E.addMonths(ui.month, +n); render(); };
actions.nearPick = ({ i }) => { ui.nearPick = +i; document.querySelector('#near').innerHTML = nearHtml(); };
actions.closeSheet = (_, s) => s.close();
actions.saveSheet = (_, s) => s.save();

let swiped = false;
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (swiped) { swiped = false; e.preventDefault(); return; }
  const openRow = document.querySelector('.swipe.open');
  if (openRow && el?.dataset.act !== 'delete') { openRow.classList.remove('open'); return; }
  if (!el || el.disabled) return;
  const sheet = topSheet(), act = sheet?.el.contains(el) && sheet.acts[el.dataset.act] || actions[el.dataset.act];
  act?.(el.dataset, sheet, el);
});
view.addEventListener('input', e => {
  const f = e.target;
  if (f.id === 'ask') { ui.ask = f.value; document.querySelector('#answer').innerHTML = askHtml(); }
  if (f.id === 'search') { ui.search = f.value; document.querySelector('#log-list').innerHTML = logList(); }
  if (f.dataset.abroad !== undefined) { ui.abroad = f.checked; document.querySelector('#answer').innerHTML = askHtml(); }
  if (f.dataset.bonus !== undefined) { S().bonusMode = f.checked; app.commit(); }
});
view.addEventListener('keydown', async e => {
  if (e.key !== 'Enter' || e.target.id !== 'ask') return;
  e.target.blur();
  const asked = ui.ask, a = await E.askSmart(asked, S());
  if (asked === ui.ask && a?.ai) document.querySelector('#answer').innerHTML = answerHtml(a);
});

// Swipe left on a purchase to delete it.
view.addEventListener('pointerdown', e => {
  const row = e.target.closest('.swipe'); if (!row || e.target.closest('.del')) return;
  const item = row.querySelector('.item'), x0 = e.clientX, y0 = e.clientY, base = row.classList.contains('open') ? -88 : 0;
  let dx = 0, on = false;
  const move = m => {
    dx = m.clientX - x0;
    if (!on && (Math.abs(dx) < 10 || Math.abs(m.clientY - y0) > Math.abs(dx))) return;
    if (!on) { on = true; row.classList.add('moving'); document.querySelectorAll('.swipe.open').forEach(r => r !== row && r.classList.remove('open')); try { item.setPointerCapture(e.pointerId); } catch { /* fine */ } }
    item.style.transform = `translateX(${Math.min(0, base + dx)}px)`;
  };
  const end = () => {
    for (const t of ['pointermove', 'pointerup', 'pointercancel']) document.removeEventListener(t, t === 'pointermove' ? move : end);
    if (!on) return;
    row.classList.remove('moving'); item.style.transform = '';
    swiped = true; later(() => { swiped = false; }, 60);
    if (base + dx < -220) remove(row.querySelector('.del').dataset.id);
    else row.classList.toggle('open', base + dx < -44);
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
});
dragGoals(view);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (day !== E.today()) { day = E.today(); ui.month = E.monthOf(day); if (!sheets.length) render(); }
  if (ui.near && Date.now() - ui.nearAt > FRESH) { ui.near = null; drawNear(); } // you've probably moved
  lookNearby(); // only does anything if the app opened while hidden
});

if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
try {
  app.state = await store.load();
  render(); lookNearby();
} catch {
  view.innerHTML = '<div class="empty"><h2>Your data couldn\'t be opened</h2><p>Close the app and open it again. If you\'re in Private Browsing, use a normal tab.</p></div>';
}
