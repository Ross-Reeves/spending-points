// All the decisions, with no screen code, so they can be tested on their own.
import { STORE_TYPES, DEFAULT_RULES, PRODUCTS, ABROAD_WORDS, ROTATING_WORDS, BOOST, WELCOME } from './data.js';

/* ---------- small helpers ---------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const cents = n => Math.round((Number(n) || 0) * 100) / 100;
export const sum = list => cents(list.reduce((a, b) => a + (Number(b) || 0), 0));
export const pad = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(new Date());
export const monthOf = date => date.slice(0, 7);
export const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1); };
export const dayGap = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export const norm = s => String(s || '').toLowerCase().replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const has = (text, word) => ` ${text} `.includes(` ${word} `);
export const typeOf = id => STORE_TYPES.find(t => t.id === id) || STORE_TYPES.find(t => t.id === 'other');
export const cardOf = (state, id) => state.cards.find(c => c.id === id);

/* ---------- finding a store or word ---------- */
export function allRules(state) {
  const mine = state.rules || [];
  const taken = new Set([...mine.map(r => norm(r.name)), ...(state.hiddenRules || [])]);
  return [...mine, ...DEFAULT_RULES.filter(r => !taken.has(norm(r.name)))];
}

// Longest matching name wins, so "Costco Gas" beats "Costco".
function matches(text, rules) {
  const t = norm(text);
  const found = [];
  if (!t) return found;
  for (const rule of rules) {
    let best = 0;
    for (const name of [rule.name, ...(rule.also || [])]) {
      const n = norm(name);
      const ok = rule.wholeOnly && name === rule.name ? t === n : has(t, n);
      if (n && ok) best = Math.max(best, n.length);
    }
    if (best) found.push({ rule, length: best });
  }
  return found.sort((a, b) => b.length - a.length);
}
export const findStore = (text, state) => matches(text, allRules(state).filter(r => r.kind !== 'word'))[0]?.rule || null;
export const findRule = (text, state) => findStore(text, state) || matches(text, allRules(state).filter(r => r.kind === 'word'))[0]?.rule || null;

/* ---------- rotating 5% quarters ---------- */
export const quarterOn = (state, date) => state.quarters.find(q => q.start <= date && date <= q.end) || null;

export function quarterDates(date) {
  const y = Number(date.slice(0, 4)), q = Math.floor((Number(date.slice(5, 7)) - 1) / 3);
  const end = new Date(y, q * 3 + 3, 0);
  return { start: `${y}-${pad(q * 3 + 1)}-01`, end: isoDate(end), label: `Q${q + 1} ${y}` };
}

export function readRotating(text, state) {
  return String(text || '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;\n•]+/)
    .map(s => s.replace(/\b(excluding|except|not including)\b.*$/i, '').trim())
    .filter(s => norm(s))
    .map(label => {
      const t = norm(label);
      const types = [];
      if (/online grocer|grocery delivery/.test(t)) types.push('onlineGrocery');
      else for (const [re, ids] of ROTATING_WORDS) if (re.test(t)) types.push(...ids);
      const stores = matches(label, allRules(state).filter(r => r.kind !== 'word')).map(f => norm(f.rule.name));
      return { label, types, stores, words: t };
    });
}

export function inRotating(quarter, type, merchant, state) {
  if (!quarter) return false;
  const text = norm(merchant), store = merchant ? findStore(merchant, state) : null;
  return readRotating(quarter.text, state).some(p =>
    p.types.includes(type) ||
    (store && p.stores.includes(norm(store.name))) ||
    (!p.types.length && text && has(text, p.words)));
}

export function capUsed(state, card, quarter) {
  if (!quarter || !card?.rotating) return 0;
  return Math.max(0, sum(state.purchases
    .filter(p => p.card === card.id && p.date >= quarter.start && p.date <= quarter.end && inRotating(quarter, p.type, p.merchant, state))
    .map(p => p.amount)));
}

export function quarterNotice(state, date = today()) {
  const card = state.cards.find(c => c.rotating);
  if (!card) return null;
  const q = quarterOn(state, date);
  if (!q || !norm(q.text)) return `Enter this quarter's ${card.short} ${card.rotating.x}x categories.`;
  if (!q.activated) return `${card.short} ${card.rotating.x}x isn't marked as activated for this quarter.`;
  return null;
}

/* ---------- which card ---------- */
function listedRate(card, type, date) {
  for (let id = type; id; id = typeOf(id).parent) {
    const r = card.rates.find(r => r.type === id && (!r.until || date <= r.until) && (!r.from || date >= r.from));
    if (r) return r.x;
    if (id === 'other') break;
  }
  return null;
}

export function rateFor(card, ctx, state) {
  const date = ctx.date || today();
  const listed = listedRate(card, ctx.type, date);
  let x = Math.max(listed || 0, card.base);
  let quarter = null, capped = false;
  for (const p of card.promos || []) {
    if (p.start <= date && date <= p.end) x += p.extra;
  }
  if (card.rotating) {
    const q = quarterOn(state, date);
    if (q?.activated && inRotating(q, ctx.type, ctx.merchant, state)) {
      const left = card.rotating.cap - capUsed(state, card, q);
      if (left <= 0) capped = true;
      else if (card.rotating.x > x) {
        const amount = Number(ctx.amount) || 0;
        // A purchase that runs past the cap earns 5x only on the part under it.
        x = amount > left ? (left * card.rotating.x + (amount - left) * x) / amount : card.rotating.x;
        quarter = quarterDates(q.start).label.split(' ')[0];
      }
    }
  }
  return { x, quarter, capped };
}

/* ---------- how rewards are shown: points only, never what they're worth ---------- */
export const points = n => `${n.toLocaleString('en-US')} point${n === 1 ? '' : 's'}`;
export const earned = (r, amount) => points(Math.round(amount * r.x + 1e-9));
export const bonusBy = state => (state.bonusBy ? ` by ${toDate(state.bonusBy).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : '');
export const welcomeText = state => `${WELCOME.points.toLocaleString('en-US')} bonus points after $${WELCOME.spend.toLocaleString('en-US')} spent${bonusBy(state)}`;
export const cardLine = r => `${r.card.short}: ${r.rate} points${r.quarter ? ` (${r.quarter} category)` : ''}${r.bonus ? ` + counts toward the ${WELCOME.points.toLocaleString('en-US')}-point bonus.` : ''}`;
export const amountLine = (r, amount) => (amount > 0 ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 })} → ${earned(r, amount)}` : '');
export const shortLine = (r, amount) => (amount > 0 ? `${r.card.short}: ${r.rate} → ${earned(r, amount)}${r.quarter ? ` (${r.quarter} category)` : ''}` : cardLine(r));

// What one card earns. value is used for ranking and is never shown.
export function scoreCard(card, ctx, state) {
  const r = rateFor(card, ctx, state), program = state.programs.find(p => p.id === card.program);
  const bonus = !!state.bonusMode && card.id === state.bonusCard && !(state.bonusBy && (ctx.date || today()) > state.bonusBy);
  return { card, x: r.x, value: r.x * (program?.cents || 0), program, rate: `${Math.round(r.x * 100) / 100}x`, quarter: r.quarter, capped: r.capped, bonus };
}
const programName = p => (/points$/i.test(p.name) ? p.name : `${p.name} points`);
// Explains a winner that doesn't show a higher multiplier than the next card.
export const goFurther = (a, b) => (a && b && a.program && b.program && a.program !== b.program && a.x > 0 && a.x <= b.x + 1e-9 && a.value > b.value + 1e-9 ? `${programName(a.program)} go further than ${programName(b.program)}.` : null);

// ctx: { type, merchant, date, amount, abroad }
export function recommend(ctx, state) {
  const store = ctx.merchant ? findStore(ctx.merchant, state) : null;
  const notes = [];
  const scored = state.cards.filter(c => !c.never).map((card, order) => {
    const r = scoreCard(card, ctx, state);
    let blocked = null;
    if (ctx.abroad && card.foreignFee !== 0) blocked = card.foreignFee ? `about ${card.foreignFee}% foreign fee` : 'foreign fee not known';
    if (store?.networks && !store.networks.includes(card.network)) blocked = `${store.name} doesn't take ${card.network}`;
    if (r.capped) notes.push(`${card.short} ${card.rotating.x}x cap reached.`);
    return { ...r, order, blocked };
  });
  const preferred = c => (c.card.id === state.bonusCard ? 0 : 1);
  const ranked = scored.filter(s => !s.blocked)
    .sort((a, b) => Math.abs(b.value - a.value) > 1e-9 ? b.value - a.value : preferred(a) - preferred(b) || a.order - b.order);
  const normalBest = ranked[0] || null;
  let normally = null;
  if (state.bonusMode) {
    const i = ranked.findIndex(r => r.card.id === state.bonusCard);
    if (i > 0) {
      normally = `Normally: ${normalBest.card.short} ${normalBest.rate} points. You're choosing the bonus.`;
      ranked.unshift(...ranked.splice(i, 1));
    }
  }
  return { ctx, ranked, best: ranked[0] || null, runnerUp: ranked[1] || null, further: goFurther(ranked[0], ranked[1]), normalBest, normally, blocked: scored.filter(s => s.blocked), notes, tips: tipsFor(ctx, state) };
}

const TRAVEL = ['travel', 'hotel', 'travelPortal', 'hotelPortal'];
export function tipsFor(ctx, state) {
  const tips = [], date = ctx.date || today();
  const flex = state.cards.find(c => c.rotating), q = quarterOn(state, date);
  const isAmazon = ctx.type === 'online' && (!ctx.merchant || norm(findStore(ctx.merchant, state)?.name) === 'amazon');
  if (isAmazon && !ctx.abroad && !state.bonusMode && flex && q?.activated && inRotating(q, 'grocery', '', state) && capUsed(state, flex, q) < flex.rotating.cap)
    tips.push(`Buy an Amazon gift card at a grocery store with ${flex.short} to get ${flex.rotating.x}x points on Amazon purchases.`);
  if (['hotel', 'hotelPortal'].includes(ctx.type) && state.cards.some(c => c.id === 'sapphire'))
    tips.push('Book through Chase Travel with Sapphire to use your $100 yearly hotel credit. The part paid by the credit earns no points.');
  if (TRAVEL.includes(ctx.type) && state.cards.some(c => c.id === 'sapphire')) tips.push(`${BOOST.text}.`);
  if (ctx.type === 'onlineGrocery') tips.push('Some online stores, like Walmart and Target, may not count as online grocery.');
  if (ctx.abroad) {
    const free = state.cards.find(c => c.foreignFee === 0 && !c.never);
    if (free) tips.push(`${free.short} has no foreign transaction fee.`);
  }
  return tips;
}

/* ---------- "I want to buy…" ---------- */
// PHASE 2 HOOK: set an async function (text, state) => answer | null here to
// add AI answers. It must call a small server of yours, never hold an API key.
let aiHelper = null;
export const setAiHelper = fn => { aiHelper = fn; };
export async function askSmart(text, state) {
  if (aiHelper) { try { const a = await aiHelper(text, state); if (a) return a; } catch { /* fall back to the on-phone answer */ } }
  return ask(text, state);
}

export function ask(text, state, opts = {}) {
  // "gas $40" asks about a $40 purchase.
  const price = String(text || '').match(/\$\s*(\d[\d,]*(?:\.\d{1,2})?)/);
  if (price) text = text.replace(price[0], ' ');
  const amount = opts.amount || (price ? cents(price[1].replace(/,/g, '')) : 0);
  const t = norm(text);
  if (!t) return null;
  const abroad = opts.abroad || ABROAD_WORDS.some(word => has(t, word));
  const base = { date: opts.date || today(), abroad, amount };
  const answer = (title, places, budget, known = true) => ({
    title, known, abroad, budget,
    places: places.map(p => ({ label: p.label, rec: recommend({ ...base, type: p.cat, merchant: p.merchant || '' }, state) })),
  });
  if (has(t, 'chase travel')) {
    const hotel = /hotel|motel|resort/.test(t);
    return answer(hotel ? 'Hotel through Chase Travel' : 'Chase Travel', [{ label: '', cat: hotel ? 'hotelPortal' : 'travelPortal' }]);
  }
  const fromRule = r => answer(r.kind === 'word' ? typeOf(r.cat).name : r.name, [{ label: '', cat: r.cat, merchant: r.kind === 'word' ? '' : r.name }], r.budget);
  const store = findStore(text, state);
  if (store) return fromRule(store);
  const product = PRODUCTS.map(p => ({ p, len: Math.max(0, ...p.words.filter(x => has(t, x)).map(x => x.length)) })).filter(x => x.len).sort((a, b) => b.len - a.len)[0];
  const word = matches(text, allRules(state).filter(r => r.kind === 'word'))[0];
  if (word && (!product || word.length >= product.len)) return fromRule(word.rule);
  if (product) return answer(text.trim(), product.p.places, product.p.budget);
  if (t.length >= 3) {
    const start = allRules(state).find(r => [r.name, ...(r.also || [])].some(n => norm(n).startsWith(t)));
    if (start) return fromRule(start);
  }
  return answer(text.trim(), [{ label: '', cat: 'other', merchant: text.trim() }], undefined, false);
}

export function budgetFor(type, rule, state, hint) {
  const id = hint || rule?.budget || typeOf(type).budget;
  return state.budgets.some(b => b.id === id && !b.archived) ? id : null;
}

/* ---------- budgets ---------- */
export const itemMonthly = i => (i.per === 'year' ? i.amount / 12 : i.amount);
export const itemsTotal = items => sum(items.map(itemMonthly));

// null = track only
export function limitIn(budget, month) {
  if (budget.overrides && month in budget.overrides) return budget.overrides[month];
  const past = budget.limits.filter(l => l.from <= month).sort((a, b) => a.from.localeCompare(b.from));
  return (past.at(-1) || budget.limits[0])?.amount ?? null;
}

export const inMonth = (state, month) => state.purchases.filter(p => monthOf(p.date) === month);
// Both ends count. Refunds and reimbursed purchases are included.
export const inRange = (state, from, to) => (from && to ? state.purchases.filter(p => p.date >= from && p.date <= to) : []);
export function clearRange(state, from, to) {
  const gone = inRange(state, from, to), ids = new Set(gone.map(p => p.id));
  state.purchases = state.purchases.filter(p => !ids.has(p.id));
  return gone;
}
export const countsToBudget = p => !p.reimbursed;
// Refunds and reimbursed purchases stay out of lists. Refunds still lower what was spent.
export const isHidden = p => p.amount < 0 || !!p.reimbursed;
export const refundedIn = (state, budgetId, month) => Math.abs(sum(inMonth(state, month).filter(p => p.budget === budgetId && p.amount < 0 && countsToBudget(p)).map(p => p.amount)));
export const spentIn = (state, budgetId, month) => sum(inMonth(state, month).filter(p => p.budget === budgetId && countsToBudget(p)).map(p => p.amount));

// soft = a guide amount: it can go over without turning orange or red.
export function ringStatus(spent, limit, soft) {
  if (limit == null) return { level: 'track', fill: 0 };
  const part = limit > 0 ? Math.max(0, spent / limit) : spent > 0 ? Infinity : 0; // refunds can take spent below zero
  if (soft) return { level: 'ok', fill: Math.min(1, part) };
  return { level: part > 1 ? 'over' : part >= 0.8 ? 'near' : 'ok', fill: Math.min(1, part) };
}

export function rings(state, month) {
  return state.budgets.map(b => {
    const spent = spentIn(state, b.id, month), limit = limitIn(b, month);
    return { budget: b, spent, limit, ...ringStatus(spent, limit, b.soft) };
  }).filter(r => !r.budget.archived || r.spent !== 0);
}

export const uncategorized = (state, month) =>
  state.purchases.filter(p => (!month || monthOf(p.date) === month) && !state.budgets.some(b => b.id === p.budget));

export function changeLimit(state, budgetId, { amount, reason, scope, items, month = monthOf(today()), date = today() }) {
  const b = state.budgets.find(x => x.id === budgetId);
  if (!norm(reason)) throw new Error('A reason is needed.');
  const from = limitIn(b, month);
  const to = amount == null ? null : cents(amount);
  if (scope === 'month') b.overrides = { ...b.overrides, [month]: to };
  else {
    b.limits = [...b.limits.filter(l => l.from !== month), { from: month, amount: to }];
    if (b.overrides) delete b.overrides[month];
    if (items) b.items = items;
  }
  state.limitChanges.push({ id: uid(), budget: budgetId, date, month, from, to, reason: reason.trim(), scope });
}

// Average of the last 3 full months, ignoring months before you started logging.
export function suggestLimit(state, budgetId, date = today()) {
  const first = state.purchases.map(p => monthOf(p.date)).sort()[0];
  const months = [1, 2, 3].map(n => addMonths(monthOf(date), -n)).filter(m => first && m >= first);
  if (!months.length) return null;
  return { average: cents(sum(months.map(m => spentIn(state, budgetId, m))) / months.length), months: months.length };
}

/* ---------- goals ---------- */
const DAYS_PER_MONTH = 365.25 / 12;
export const savedFor = goal => sum(goal.adds.map(a => a.amount));

export function goalStatus(goal, date = today()) {
  const saved = savedFor(goal), left = cents(Math.max(0, goal.target - saved));
  const out = { saved, left, fill: goal.target > 0 ? Math.max(0, Math.min(1, saved / goal.target)) : 0, close: goal.target > 0 && saved >= goal.target * 0.8, monthly: null, weekly: null, badge: null };
  if (goal.done) return { ...out, badge: 'done' };
  if (!left) return { ...out, badge: 'ready' };
  if (!goal.date) return out;
  const days = dayGap(date, goal.date);
  if (days <= 0) return { ...out, monthly: left, weekly: left, badge: 'late' };
  out.monthly = cents(left / Math.max(1, days / DAYS_PER_MONTH));
  out.weekly = cents(left / Math.max(1, days / 7));
  const span = Math.max(1, dayGap(goal.created, goal.date)), gone = Math.max(0, dayGap(goal.created, date));
  const began = goal.startSaved || 0;
  const expected = began + (goal.target - began) * Math.min(1, gone / span);
  const week = (goal.target - began) / span * 7; // one week of slack
  out.badge = saved + week >= expected ? 'on' : 'behind';
  return out;
}

export function goalsOverview(state, date = today()) {
  const open = state.goals.filter(g => !g.done);
  const buckets = new Map();
  for (const g of open) {
    const key = g.bucket || '';
    const row = buckets.get(key) || { bucket: state.buckets.find(b => b.id === key) || null, count: 0, monthly: 0 };
    const need = goalStatus(g, date).monthly; if (need != null) row.count++; row.monthly = cents(row.monthly + (need || 0));
    buckets.set(key, row);
  }
  const rows = [...buckets.values()].map(r => ({ ...r, short: r.bucket?.deposit != null && r.monthly > r.bucket.deposit ? cents(r.monthly - r.bucket.deposit) : 0 }));
  return { total: sum(rows.map(r => r.monthly)), rows, undated: open.filter(g => !g.date).length };
}

export function goalBuy(goal, state, date = today()) {
  if (goal.type) return { known: true, title: goal.name, places: [{ label: '', rec: recommend({ type: goal.type, date, amount: goal.target }, state) }] };
  return ask(goal.name, { ...state }, { date, amount: goal.target });
}

// A trip: by its kind of purchase, or by its name ("Bolivia", "Flight home").
export function isTravelGoal(goal, state) {
  if (goal.type) return [...TRAVEL, 'vacationHome'].includes(goal.type);
  const a = ask(goal.name, state);
  return !!a && ((!a.known && a.abroad) || a.places.some(p => TRAVEL.includes(p.rec.ctx.type)));
}
// What the goal's points could buy with Points Boost. Counts points you have, or the target before you have any.
export function travelWorth(goal, state) {
  const n = goal.points?.have || goal.points?.need;
  return n && isTravelGoal(goal, state) ? `${points(n)} ≈ $${Math.round(n * BOOST.dollarsPerPoint).toLocaleString('en-US')} in travel` : null;
}
