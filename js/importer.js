// Reads bank CSVs. Account and card number columns are never read, and long
// digit runs are removed from descriptions before anything is kept.
import { norm, cents, dayGap, findStore, budgetFor, typeOf, pad, uid } from './engine.js';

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

const PRIVATE = /\b(account|acct|card|routing|member|number|balance|check|suffix)\b/;
const pick = (heads, ...tests) => { for (const t of tests) { const i = heads.findIndex(h => t.test(h) && !PRIVATE.test(h)); if (i >= 0) return i; } return -1; };

export function readBankCsv(text) {
  const rows = parseCsv(text);
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const heads = rows[i].map(norm);
    const col = {
      date: pick(heads, /^transaction date$/, /^date$/, /^posting date$/, /^post(ed)? date$/, /\bdate\b/),
      desc: pick(heads, /^description$/, /^(payee|merchant|name)$/, /description|merchant|payee|details/),
      memo: pick(heads, /^memo$/, /memo|note|extended/),
      amount: pick(heads, /^amount$/, /^transaction amount$/, /^amount(?! (debit|credit))/),
      debit: pick(heads, /debit|withdrawal/),
      credit: pick(heads, /credit|deposit/),
      type: pick(heads, /^type$/, /transaction type|^type\b|debit or credit/),
      category: pick(heads, /category/),
    };
    if (col.date < 0 || (col.desc < 0 && col.memo < 0) || (col.amount < 0 && col.debit < 0)) continue;
    // A Card column holds a name to match, never a number: digits are removed below.
    col.card = heads.findIndex(h => /^((credit|payment|which) )?card( (name|used))?$/.test(h));
    const bank = heads.includes('transaction date') && heads.includes('post date') && heads.includes('type') && col.amount >= 0 ? 'chase' : 'bank';
    const at = (r, k) => (col[k] >= 0 ? (r[col[k]] || '').trim() : '');
    // Separate debit and credit columns are how credit unions export. Anything else could be from anywhere.
    const guess = bank === 'chase' ? 'chase' : col.debit >= 0 && col.credit >= 0 ? 'bank' : null;
    let unreadable = 0;
    const lines = [];
    for (const r of rows.slice(i + 1)) {
      const date = readDate(at(r, 'date'));
      const debit = readAmount(at(r, 'debit')), credit = readAmount(at(r, 'credit'));
      let amount = col.amount >= 0 ? readAmount(at(r, 'amount')) : debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null;
      if (!date || amount == null) { unreadable++; continue; }
      const kind = at(r, 'type');
      if (bank === 'bank' && col.amount >= 0) {
        if (/^(debit|dr|withdrawal)\b/i.test(kind)) amount = -Math.abs(amount);
        if (/^(credit|cr|deposit)\b/i.test(kind)) amount = Math.abs(amount);
      }
      const desc = cleanText(at(r, 'desc')), memo = cleanText(at(r, 'memo'));
      const vague = !desc || /^(point of sale|pos|withdrawal|debit|card purchase|purchase|ach|external|visa debit|check ?card)\b/i.test(desc);
      const merchant = cleanMerchant(vague && memo ? memo : desc.replace(/^(point of sale|pos|visa debit|debit card|card)?\s*(withdrawal|purchase|debit)\s*(at|-|:|\/)?\s*/i, '') || desc);
      lines.push({ date, amount, merchant, text: `${desc} ${memo}`.trim(), kind, bankCategory: at(r, 'category'), cardText: cleanText(at(r, 'card')) });
    }
    // Most files show purchases as negatives. If nothing is negative, purchases are the positives.
    const flip = bank === 'bank' && lines.length > 0 && !lines.some(l => l.amount < 0);
    return { bank, guess, hasCards: lines.some(l => norm(l.cardText)), lines, flip, unreadable };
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
export function skipReason(line, bank, flip) {
  const spend = flip ? line.amount > 0 : line.amount < 0;
  const t = norm(`${line.text} ${line.kind}`);
  if (bank === 'chase') {
    if (/^payment/i.test(line.kind)) return 'Card payment';
    if (/^(return|refund)/i.test(line.kind)) return 'Refund';
    return spend ? null : 'Credit or refund';
  }
  if (!spend) return /refund|return|reversal/.test(t) ? 'Refund' : 'Money in';
  if (/\b(venmo|zelle|cash app)\b/.test(t)) return null;
  if (/\b(chase|credit card|credit crd|crd|visa|mastercard|amex|american express|discover|capital one|citi|loan)\b.{0,30}\b(payment|pymt|pmt|epay|autopay|e payment)\b/.test(t) ||
      /\b(payment|pmt|pymt)\b.{0,12}\b(to|for)\b.{0,20}\b(visa|loan|credit card|mastercard)\b/.test(t)) return 'Card payment';
  if (/\b(transfer|xfer|trnsfr)\b/.test(t) || /\bto (share|savings|checking)\b/.test(t)) return 'Transfer';
  return null;
}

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

// Each line keeps the card named in its own Card column. cardId fills in the
// rest, or replaces every one when useOne is on.
export function planImport(file, cardId, state, flip = file.flip, useOne = false) {
  const plan = { ready: [], duplicates: [], already: [], skipped: [] };
  const seen = new Map();
  for (const p of state.purchases) if (p.importKey) seen.set(p.importKey, (seen.get(p.importKey) || 0) + 1);
  const claimed = new Set();
  const open = [];
  for (const line of file.lines) {
    const own = useOne ? null : matchCard(line.cardText, state.cards);
    const reason = skipReason(line, file.bank, flip);
    const rule = findStore(`${line.merchant} ${line.text}`, state);
    const chaseType = CHASE_TYPES[norm(line.bankCategory)];
    const type = rule?.cat || chaseType || 'other';
    const row = {
      id: uid(), importKey: importKey(line), date: line.date, amount: Math.abs(line.amount), merchant: rule && !rule.learned ? rule.name : line.merchant || 'Unknown',
      note: '', type, budget: rule || chaseType ? budgetFor(type, rule, state) : null, card: own?.id || cardId || '', reimbursed: false, business: false, source: 'csv',
    };
    if (reason) { plan.skipped.push({ row, reason, take: false }); continue; }
    if (seen.get(row.importKey) > 0) { seen.set(row.importKey, seen.get(row.importKey) - 1); plan.already.push(row); continue; }
    open.push({ row, line });
  }
  // Match the surest pairs first so one logged purchase can't hide two bank lines.
  const pairs = [];
  for (const o of open) for (const p of state.purchases) {
    if (p.importKey) continue;
    const gap = Math.abs(dayGap(p.date, o.row.date));
    if (Math.abs(p.amount - o.row.amount) > 0.004 || gap > 3) continue;
    const name = p.merchant || p.note;
    const same = similar(name, `${o.row.merchant} ${o.line.text}`, state) || similar(name, o.row.merchant, state);
    pairs.push({ o, p, gap, score: same ? 0 : name ? 20 : 10, same, named: !!name });
  }
  pairs.sort((a, b) => a.score + a.gap - (b.score + b.gap));
  for (const x of pairs) {
    if (x.o.match || claimed.has(x.p.id)) continue;
    x.o.match = x; claimed.add(x.p.id);
  }
  for (const o of open) {
    if (o.match) plan.duplicates.push({ row: o.row, existing: o.match.p, sure: o.match.same, take: !o.match.same && o.match.named });
    else plan.ready.push(o.row);
  }
  return plan;
}

export const toAdd = plan => [...plan.ready, ...plan.duplicates.filter(d => d.take).map(d => d.row), ...plan.skipped.filter(s => s.take).map(s => s.row)];

export function applyImport(plan, state) {
  const add = toAdd(plan);
  for (const d of plan.duplicates) if (!d.take) {
    const p = state.purchases.find(x => x.id === d.existing.id);
    if (p) { p.importKey = d.row.importKey; if (d.row.card) p.card = d.row.card; if (!p.merchant) p.merchant = d.row.merchant; }
  }
  state.purchases.push(...add);
  return add;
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
