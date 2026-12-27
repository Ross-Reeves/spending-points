// Reads bank CSVs. Account and card number columns are never read, and long
// digit runs are removed from descriptions before anything is kept.
import { norm, cents, dayGap, findStore, budgetFor, typeOf, pad, uid } from './engine.js';
import { TYPE_FOR } from './data.js';

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  // Text copied out of a spreadsheet has tabs between columns instead of commas.
  const top = text.split(/\r?\n/, 6).join('\n'), comma = top.split('\t').length > top.split(',').length ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === comma) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

export function readDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/))) { [, mo, d, y] = m; if (y.length === 2) y = '20' + y; }
  else return null;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  return `${y}-${pad(+mo)}-${pad(+d)}`;
}

export function readAmount(s) {
  s = String(s || '').trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || /-/.test(s);
  const n = parseFloat(s.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? cents(negative ? -n : n) : null;
}

export const cleanText = s => String(s || '')
  .replace(/[x*#•]*\d[\d-]{3,}\b/gi, ' ')   // account, card, store and reference numbers
  .replace(/\s+/g, ' ').trim();

const cleanMerchant = s => cleanText(s).replace(/^(sq|tst|sp|pp|paypal|py|dd)\s*\*\s*/i, '').replace(/[\s#*-]+$/, '').trim();

// A note is kept as written, except for anything as long as a card number.
const cleanNote = s => String(s || '').replace(/\d(?:[ -]?\d){11,}/g, '').trim();
// Any mark counts as yes, unless it says no.
const saysYes = s => { const t = String(s || '').trim(); return !!t && !/^(n|no|none|false|f|0|0\.00|off|n\/a|na|-+|–|—|✗|✘|❌|not .*)$/i.test(t); };

const PRIVATE = /\b(account|acct|card|routing|member|number|balance|check|suffix)\b/;
const pick = (heads, ...tests) => { for (const t of tests) { const i = heads.findIndex(h => t.test(h) && !PRIVATE.test(h)); if (i >= 0) return i; } return -1; };

export function readBankCsv(text) {
  const rows = parseCsv(text);
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const heads = rows[i].map(norm);
    const col = {
      date: pick(heads, /^transaction date$/, /^date$/, /^posting date$/, /^post(ed)? date$/, /\bdate\b/),
      desc: pick(heads, /^description$/, /^(payee|merchant|name)$/, /description|merchant|payee|details/),
      memo: pick(heads, /^memo$/, /memo|extended/),
      note: pick(heads, /^(my )?notes?$/),
      amount: pick(heads, /^amount$/, /^transaction amount$/, /^amount(?! (debit|credit))/),
      debit: pick(heads, /debit|withdrawal/),
      credit: pick(heads, /credit|deposit/),
      type: pick(heads, /^type$/, /transaction type|^type\b|debit or credit/),
      category: pick(heads, /^(budget )?category$/, /category/),
      reimbursed: pick(heads, /^(is )?reimburs(ed|able|ement)?( (y n|yes no))?$/),
      business: pick(heads, /^(is )?business( (expense|purchase|llc|y n|yes no))?$/),
    };
    if (col.desc < 0 && col.memo < 0) col.memo = col.note >= 0 ? col.note : pick(heads, /note/);
    if (col.date < 0 || (col.desc < 0 && col.memo < 0) || (col.amount < 0 && col.debit < 0)) continue;
    // A Card column holds a name to match, never a number: digits are removed below.
    col.card = heads.findIndex(h => /^((credit|payment|which) )?card( (name|used))?$/.test(h));
    const bank = heads.includes('transaction date') && heads.includes('post date') && heads.includes('type') && col.amount >= 0 ? 'chase' : 'bank';
    const at = (r, k) => (col[k] >= 0 ? (r[col[k]] || '').trim() : '');
    // Separate debit and credit columns are how credit unions export. Anything else could be from anywhere.
    const guess = bank === 'chase' ? 'chase' : col.debit >= 0 && col.credit >= 0 ? 'bank' : null;
    let unreadable = 0, typed = false;
    const lines = [];
    for (const r of rows.slice(i + 1)) {
      const date = readDate(at(r, 'date'));
      const debit = readAmount(at(r, 'debit')), credit = readAmount(at(r, 'credit'));
      let amount = col.amount >= 0 ? readAmount(at(r, 'amount')) : debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null;
      if (!date || amount == null) { unreadable++; continue; }
      const kind = at(r, 'type');
      if (bank === 'bank' && col.amount >= 0) {
        if (/^(debit|dr|withdrawal)\b/i.test(kind)) { amount = -Math.abs(amount); typed = true; }
        if (/^(credit|cr|deposit)\b/i.test(kind)) { amount = Math.abs(amount); typed = true; }
      }
      const desc = cleanText(at(r, 'desc')), memo = cleanText(at(r, 'memo'));
      const vague = !desc || /^(point of sale|pos|withdrawal|debit|card purchase|purchase|ach|external|visa debit|check ?card)\b/i.test(desc);
      const merchant = cleanMerchant(vague && memo ? memo : desc.replace(/^(point of sale|pos|visa debit|debit card|card)?\s*(withdrawal|purchase|debit)\s*(at|-|:|\/)?\s*/i, '') || desc);
      lines.push({ date, amount, merchant, text: `${desc} ${memo}`.trim(), kind, category: at(r, 'category'), cardText: cleanText(at(r, 'card')),
        reimbursed: saysYes(at(r, 'reimbursed')), business: saysYes(at(r, 'business')), note: cleanNote(at(r, 'note')) });
    }
    // Banks usually show purchases as negatives. In a list where they are the positives, a negative is a refund.
    const has = { category: col.category >= 0, reimbursed: col.reimbursed >= 0, business: col.business >= 0, note: col.note >= 0 && col.note !== col.memo };
    const up = lines.filter(l => l.amount > 0).length, down = lines.filter(l => l.amount < 0).length;
    const ownList = has.reimbursed || has.business || has.note, account = heads.some(h => /\bbalance\b/.test(h));
    const flip = bank === 'bank' && col.amount >= 0 && !typed && up > 0 && (!down || (!account && (up > down || (up === down && ownList))));
    return { bank, guess, has, hasCards: lines.some(l => norm(l.cardText)), lines, flip, unreadable };
  }
  return null;
}

/* ---------- which card ---------- */
const FILLER = new Set(['card', 'credit', 'the', 'my', 'ending', 'in', 'account', 'world', 'elite', 'signature']);
const NETWORKS = new Set(['visa', 'mastercard', 'american', 'express', 'amex', 'discover']);

// "Chase Freedom Flex", "Freedom Flex" and "Flex" are all the same card. If the
// words could mean two cards ("Chase"), or name one that isn't here, there's no match.
export function matchCard(text, cards) {
  const t = norm(text);
  if (!t) return null;
  const only = list => (list.length === 1 ? list[0] : null);
  const exact = cards.filter(c => norm(c.name) === t || norm(c.short) === t);
  if (exact.length) return only(exact);
  const words = t.split(' ').filter(w => !FILLER.has(w));
  if (words.some(w => !NETWORKS.has(w))) {
    const fits = more => cards.filter(c => { const own = norm(`${c.name} ${c.short} ${more ? c.network : ''}`).split(' '); return words.every(w => own.includes(w)); });
    const byName = fits(false);
    const hit = only(byName.length ? byName : fits(true));
    if (hit || byName.length) return hit;
  }
  const joined = words.join('');
  return joined.length >= 6 ? only(cards.filter(c => norm(c.name).replace(/ /g, '').endsWith(joined))) : null;
}

// A starting choice for the picker. It never limits which cards can be picked.
export function guessCard(file, cards) {
  // A card name that isn't in the app needs a person to decide.
  if (!file.guess || file.lines.some(l => norm(l.cardText) && !matchCard(l.cardText, cards))) return '';
  const fits = cards.filter(c => (file.guess === 'chase' ? c.csv === 'chase' : c.csv !== 'chase'));
  // Debit and credit columns mean a checking account, so prefer the debit card.
  return ((file.guess === 'bank' && fits.find(c => /\b(debit|checking)\b/.test(norm(`${c.name} ${c.short}`)))) || fits[0])?.id || '';
}

/* ---------- sorting lines into buy / skip / duplicate ---------- */
const CARD_PAYMENT = /\b(chase|credit card|credit crd|crd|visa|mastercard|amex|american express|discover|capital one|citi|loan)\b.{0,30}\b(payment|pymt|pmt|epay|autopay|e payment)\b|\b(payment|pmt|pymt)\b.{0,12}\b(to|for)\b.{0,20}\b(visa|loan|credit card|mastercard)\b/;
const PAID_THE_CARD = /^payment\b|\bpayment\b.{0,12}\b(thank|received)\b|\b(autopay|auto pay|online payment|mobile payment|automatic payment)\b/;
const TRANSFER = /\b(transfer|xfer|trnsfr)\b|\bto (share|savings|checking)\b/;

// Money coming back is only taken as a refund when the file makes that clear.
export function skipReason(line, bank, flip) {
  const spend = flip ? line.amount > 0 : line.amount < 0;
  const t = norm(`${line.text} ${line.kind}`);
  if (!line.amount) return 'No amount';
  if (bank === 'chase') {
    if (/^payment/i.test(line.kind)) return 'Card payment';
    if (/^(return|refund)/i.test(line.kind)) return null;
    return spend ? null : 'Credit';
  }
  if (!spend && !flip) return /refund|return|reversal/.test(t) ? 'Refund' : 'Money in';
  if (/\b(venmo|zelle|cash app)\b/.test(t)) return null;
  if (CARD_PAYMENT.test(t) || (!spend && PAID_THE_CARD.test(t))) return 'Card payment';
  if (TRANSFER.test(t)) return 'Transfer';
  return null;
}

// Purchases are saved as positives and refunds as negatives, whichever way the file writes them.
const signed = (line, flip, reason) => {
  const spend = flip ? line.amount > 0 : line.amount < 0;
  return cents(spend || reason === 'Card payment' ? Math.abs(line.amount) : -Math.abs(line.amount));
};

const DULL = new Set(['the', 'and', 'store', 'market', 'shop', 'com', 'www', 'inc', 'llc', 'purchase', 'online', 'food', 'station', 'restaurant', 'grill']);
export function similar(a, b, state) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  const sx = findStore(a, state), sy = findStore(b, state);
  if (sx && sy) return norm(sx.name) === norm(sy.name);
  const jx = x.replace(/ /g, ''), jy = y.replace(/ /g, '');
  if (Math.min(jx.length, jy.length) >= 4 && (jx.includes(jy) || jy.includes(jx))) return true;
  // Compare on the first real word: statements end with a city, which proves nothing.
  const first = s => s.split(' ').find(w => w.length >= 4 && !DULL.has(w));
  return (!!first(x) && y.split(' ').includes(first(x))) || (!!first(y) && x.split(' ').includes(first(y)));
}

// Chase's own category says how the store was coded, so it is a good second opinion.
const CHASE_TYPES = { 'food and drink': 'dining', groceries: 'grocery', gas: 'gas', travel: 'travel' };

export const importKey = l => `${l.date}|${Math.abs(l.amount).toFixed(2)}|${norm(l.text || l.merchant)}`;

// Chase's own words describe the store. They aren't budget categories to add.
const CHASE_WORDS = new Set(['food and drink', 'groceries', 'gas', 'travel', 'shopping', 'entertainment', 'bills and utilities', 'health and wellness', 'home', 'personal', 'professional services', 'automotive', 'education', 'gifts and donations', 'fees and adjustments', 'miscellaneous']);
const plainName = s => norm(String(s || '').replace(/\([^)]*\)/g, ' '));

// Finds the budget category a file names. "Self-investing" also fits
// "Self-investing (books, courses)", and "Groceries" fits "Groceries / household".
function namedBudget(text, state) {
  const t = norm(text), plain = plainName(text), list = state.budgets.filter(b => !b.archived);
  const exact = list.find(b => norm(b.name) === t) || state.budgets.find(b => norm(b.name) === t);
  if (exact || !plain) return exact || null;
  const same = list.filter(b => plainName(b.name) === plain);
  const close = same.length ? same : list.filter(b => plainName(b.name).startsWith(plain + ' '));
  return close.length === 1 ? close[0] : null;
}

// Each line keeps the card named in its own Card column. cardId fills in the
// rest, or replaces every one when useOne is on. Category names the app doesn't
// have are added on import unless addCategories is off.
export function planImport(file, cardId, state, flip = file.flip, useOne = false, addCategories = true) {
  const plan = { ready: [], duplicates: [], skipped: [], newBudgets: [], unknownCategories: [] };
  const propose = (id, name) => { if (!plan.newBudgets.some(b => b.id === id)) plan.newBudgets.push({ id, name }); return id; };
  const other = () => (state.budgets.find(b => b.id === 'other') || namedBudget('Other', state))?.id || propose('other', 'Other');
  const fromFile = text => {
    const t = norm(text);
    if (!t || /^(needs category|uncategorized|none|n a)$/.test(t)) return null;
    const known = namedBudget(text, state);
    if (file.bank === 'chase' && CHASE_WORDS.has(t) && norm(known?.name) !== t) return null;
    if (known) return known.id;
    if (t === 'other') return other();
    if (!plan.unknownCategories.some(x => norm(x) === t)) plan.unknownCategories.push(text.trim());
    return addCategories ? propose(`file-${t.replace(/ /g, '-')}`, text.trim()) : null;
  };
  const open = [];
  file.lines.forEach((line, n) => {
    const own = useOne ? null : matchCard(line.cardText, state.cards);
    const reason = skipReason(line, file.bank, flip);
    const rule = findStore(`${line.merchant} ${line.text}`, state);
    const chaseType = CHASE_TYPES[norm(line.category)];
    const named = reason ? null : fromFile(line.category);
    const type = rule?.cat || chaseType || (named !== 'home' && TYPE_FOR[named]) || 'other';
    const auto = rule?.budget === 'other' ? (reason ? null : other()) : rule || chaseType ? budgetFor(type, rule, state) : null;
    const row = {
      id: uid(), importKey: importKey(line), date: line.date, amount: signed(line, flip, reason), merchant: rule && !rule.learned && !rule.keepName ? rule.name : line.merchant || 'Unknown',
      note: line.note, type, budget: named || auto, card: own?.id || cardId || '', reimbursed: line.reimbursed, business: line.business, source: 'csv',
    };
    if (reason) plan.skipped.push({ n, row, reason, take: false });
    else open.push({ n, row, line, given: { ...file.has, category: !!named } });
  });
  // Same card, same amount, within 3 days. Pair the surest ones first, so one
  // saved purchase can't hide two lines in the file.
  const pairs = [];
  for (const o of open) for (const p of state.purchases) {
    const gap = Math.abs(dayGap(p.date, o.row.date));
    if (p.card !== o.row.card || Math.abs(p.amount - o.row.amount) > 0.004 || gap > 3) continue;
    const name = p.merchant || p.note;
    const same = similar(name, `${o.row.merchant} ${o.line.text}`, state) || similar(name, o.row.merchant, state);
    pairs.push({ o, p, score: gap + (p.importKey === o.row.importKey ? -10 : same ? 0 : name ? 20 : 10) });
  }
  pairs.sort((a, b) => a.score - b.score);
  const claimed = new Set();
  for (const x of pairs) {
    if (x.o.match || claimed.has(x.p.id)) continue;
    x.o.match = x.p; claimed.add(x.p.id);
  }
  for (const o of open) {
    // choice is 'skip', 'replace' or 'add'. It stays empty until a person picks.
    if (o.match) plan.duplicates.push({ n: o.n, row: o.row, existing: o.match, given: o.given, choice: null });
    else plan.ready.push(o.row);
  }
  return plan;
}

// The saved purchase after Replace. Anything the file has no column for is kept.
export function replaced(existing, row, given, state) {
  const keepBudget = !given.category && state.budgets.some(b => b.id === existing.budget);
  return {
    ...existing, date: row.date, amount: row.amount, card: row.card, importKey: row.importKey, source: 'csv',
    merchant: row.merchant === 'Unknown' ? existing.merchant : row.merchant,
    budget: keepBudget ? existing.budget : row.budget,
    type: keepBudget || row.budget === existing.budget ? existing.type : row.type,
    reimbursed: given.reimbursed ? row.reimbursed : existing.reimbursed,
    business: given.business ? row.business : existing.business,
    note: given.note ? row.note : existing.note,
  };
}

export const undecided = plan => plan.duplicates.filter(d => !d.choice).length;
export const toAdd = plan => [...plan.ready, ...plan.duplicates.filter(d => d.choice === 'add').map(d => d.row), ...plan.skipped.filter(s => s.take).map(s => s.row)];

export function applyImport(plan, state) {
  if (undecided(plan)) throw new Error('Some duplicates still need a choice.');
  const added = toAdd(plan), before = [], changed = [];
  for (const d of plan.duplicates) if (d.choice === 'replace') {
    const i = state.purchases.findIndex(p => p.id === d.existing.id);
    if (i < 0) { added.push(d.row); continue; } // deleted since the preview
    before.push(state.purchases[i]);
    changed.push(state.purchases[i] = replaced(state.purchases[i], d.row, d.given, state));
  }
  const newBudgets = plan.newBudgets.filter(b => [...added, ...changed].some(p => p.budget === b.id));
  for (const b of newBudgets) state.budgets.push({ id: b.id, name: b.name, emoji: b.id === 'other' ? '🛍️' : '🏷️', limits: [{ from: '0000-00', amount: null }], overrides: {}, items: [], archived: false });
  state.purchases.push(...added);
  return { added, changed, before, newBudgets };
}

export function undoImport(done, state) {
  const gone = new Set(done.added.map(p => p.id)), old = new Map(done.before.map(p => [p.id, p]));
  state.purchases = state.purchases.filter(p => !gone.has(p.id)).map(p => old.get(p.id) || p);
  state.budgets = state.budgets.filter(b => !done.newBudgets.some(n => n.id === b.id) || state.purchases.some(p => p.budget === b.id));
}

export function learnStore(state, purchase) {
  const name = norm(purchase.merchant).replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ');
  if (name.length < 3 || name === 'unknown') return false;
  const known = findStore(purchase.merchant, state);
  const label = known ? known.name : name;
  state.rules = state.rules.filter(r => norm(r.name) !== norm(label));
  state.rules.push({ ...(known || {}), name: label, cat: purchase.type, budget: purchase.budget, learned: !known || !!known.learned });
  return true;
}
export const typeName = id => typeOf(id).name;

// iPhones gray out files when a file filter is set, so any file can be picked
// and is checked here instead. Errors are written for the person to read.
export async function readTextFile(file) {
  let bytes;
  try { bytes = new Uint8Array(await file.arrayBuffer()); }
  catch { throw new Error("Your phone couldn't open that file. If it's in iCloud, open it once in the Files app so it downloads, then try again. You can also paste the text below."); }
  if (!bytes.length) throw new Error('That file is empty.');
  const start = String.fromCharCode(...bytes.slice(0, 4));
  if (start === '%PDF') throw new Error("That's a PDF, which can't be read yet. Pick a CSV for purchases, or a .json file for settings.");
  if (start.startsWith('PK') || start === '\xD0\xCF\x11\xE0') throw new Error("That's an Excel, Numbers or zip file. Pick a CSV for purchases, or a .json file for settings.");
  const wide = start.startsWith('\xFF\xFE') ? 'utf-16le' : start.startsWith('\xFE\xFF') ? 'utf-16be' : null;
  if (!wide && bytes.slice(0, 2000).includes(0)) throw new Error("That file isn't text, so it can't be read. Pick a different file.");
  return new TextDecoder(wide || 'utf-8').decode(bytes);
}

// PHASE 2 HOOK: for PDF statements, read the PDF before readTextFile refuses it
// and return the same shape as readBankCsv.
