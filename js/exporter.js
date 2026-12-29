import { rings, inMonth, sum, cents, cardOf, monthOf, capUsed, goalStatus, uncategorized, toDate, uid } from './engine.js';
import { freshState, DEFAULT_BUDGETS } from './data.js';

export const money = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const monthName = m => toDate(m + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

// Text that starts like a formula is quoted so spreadsheets don't run it.
const cell = v => {
  if (v == null) return '';
  let s = String(v);
  if (typeof v !== 'number' && /^[=+\-@\t]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = rows => rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';

const budgetName = (state, id) => state.budgets.find(b => b.id === id)?.name || 'Needs category';
const byDate = (a, b) => a.date.localeCompare(b.date);

export function monthlySummary(state, month) {
  const all = inMonth(state, month).sort(byDate);
  const mine = all.filter(p => !p.reimbursed), paidBack = all.filter(p => p.reimbursed), biz = all.filter(p => p.business);
  const cats = rings(state, month), loose = uncategorized(state, month).filter(p => !p.reimbursed);
  const cards = state.cards.map(c => ({ c, total: sum(all.filter(p => p.card === c.id).map(p => p.amount)) })).filter(x => x.total);
  const changes = state.limitChanges.filter(c => monthOf(c.date) === month);
  const flex = state.cards.find(c => c.rotating);
  const lastDay = `${month}-31`;
  const quarter = state.quarters.find(q => q.start <= lastDay && q.end >= `${month}-01`);
  const upTo = { ...state, purchases: state.purchases.filter(p => p.date <= lastDay) };
  const used = quarter && flex ? capUsed(upTo, flex, quarter) : null;
  const goals = state.goals.map(g => ({ g, s: goalStatus(g), added: sum(g.adds.filter(a => !a.start && monthOf(a.date) === month).map(a => a.amount)) }));

  const head = ['Section', 'Date', 'Name', 'Category', 'Card', 'Amount', 'Limit', 'Difference', 'Note'];
  const line = (section, p) => [section, p.date, p.merchant || '', budgetName(state, p.budget), cardOf(state, p.card)?.name || '', p.amount, '', '', p.note || ''];
  const rows = [head,
    ['Total', '', 'My spending (without reimbursed)', '', '', sum(mine.map(p => p.amount))],
    ['Total', '', 'Reimbursed', '', '', sum(paidBack.map(p => p.amount))],
    ...cats.map(r => ['Category', '', r.budget.name, r.budget.name, '', r.spent, r.limit ?? '', r.limit == null ? '' : cents(r.limit - r.spent), r.limit == null ? 'Track only' : '']),
    ...(loose.length ? [['Category', '', 'Needs category', '', '', sum(loose.map(p => p.amount))]] : []),
    ...cards.map(x => ['Card', '', x.c.name, '', x.c.name, x.total, '', '', 'Includes reimbursed']),
    ...(used == null ? [] : [['Quarterly 5% cap', '', flex.name, '', flex.name, Math.min(used, flex.rotating.cap), flex.rotating.cap, cents(Math.max(0, flex.rotating.cap - used)), quarter.text]]),
    ...changes.map(c => ['Limit change', c.date, budgetName(state, c.budget), budgetName(state, c.budget), '', c.to ?? '', c.from ?? '', '', `${c.reason} (${c.scope === 'month' ? 'this month only' : 'from now on'}; Amount = new, Limit = old)`]),
    ...goals.map(x => ['Goal', x.g.done || x.g.date || '', x.g.name, '', '', x.s.saved, x.g.target, x.s.left, `Added this month: ${x.added.toFixed(2)}`]),
    ...paidBack.map(p => line('Reimbursed', p)),
    ...biz.map(p => line('Business', p)),
    ...all.map(p => line('Purchase', p)),
  ].map(r => [...r, ...Array(Math.max(0, head.length - r.length)).fill('')]);

  const list = ps => ps.map(p => `- ${p.date}  ${p.merchant || p.note || 'Purchase'}  ${money(p.amount)}${p.reimbursed && p.business ? ' (reimbursed, business)' : ''}`);
  const part = (title, lines) => (lines.length ? ['', title, ...lines] : []);
  const text = [
    `Spending & Points: ${monthName(month)}`,
    `My spending: ${money(sum(mine.map(p => p.amount)))} across ${mine.length} purchases`,
    ...part('BY CATEGORY', [
      ...cats.map(r => `- ${r.budget.name}: ${money(r.spent)}${r.limit == null ? ' (track only)' : ` of ${money(r.limit)}${r.budget.soft ? ' (guide only)' : ''}${r.level === 'over' ? `, OVER by ${money(r.spent - r.limit)}` : ''}`}`),
      ...(loose.length ? [`- Needs category: ${money(sum(loose.map(p => p.amount)))}`] : [])]),
    ...part('BY CARD (includes reimbursed)', cards.map(x => `- ${x.c.name}: ${money(x.total)}`)),
    ...(used == null ? [] : ['', `${flex.short.toUpperCase()} 5% CAP: ${money(Math.min(used, flex.rotating.cap))} of ${money(flex.rotating.cap)} used by the end of this month`]),
    ...part('LIMIT CHANGES', changes.map(c => `- ${c.date}  ${budgetName(state, c.budget)}: ${c.from == null ? 'no limit' : money(c.from)} to ${c.to == null ? 'no limit' : money(c.to)} (${c.scope === 'month' ? 'this month only' : 'from now on'}). ${c.reason}`)),
    ...part('GOALS (progress as of today)', goals.map(x => `- ${x.g.name}: ${money(x.s.saved)} of ${money(x.g.target)}, added ${money(x.added)} this month${x.g.done ? `, done ${x.g.done}` : ''}`)),
    ...part(`REIMBURSED (not in my spending): ${money(sum(paidBack.map(p => p.amount)))}`, list(paidBack)),
    ...part(`BUSINESS: ${money(sum(biz.map(p => p.amount)))}`, list(biz)),
    '',
  ].join('\n');
  return { csv: toCsv(rows), text };
}

export function businessCsv(state, year) {
  const list = state.purchases.filter(p => p.business && p.date.startsWith(String(year))).sort(byDate);
  return { count: list.length, total: sum(list.map(p => p.amount)), csv: toCsv([['Date', 'Merchant', 'Amount', 'Category', 'Note'], ...list.map(p => [p.date, p.merchant || '', p.amount, budgetName(state, p.budget), p.note || ''])]) };
}

/* ---------- backup and settings files ---------- */
export const backupJson = state => JSON.stringify({ kind: 'spending-points-backup', saved: new Date().toISOString(), state }, null, 1);

const arrays = ['cards', 'programs', 'quarters', 'budgets', 'limitChanges', 'rules', 'hiddenRules', 'purchases', 'buckets', 'goals'];

export function readAppFile(text) {
  let data;
  const clean = String(text).replace(/^\uFEFF/, '').trim();
  try { data = JSON.parse(clean); } catch {
    // Mail and notes apps can swap in curly quotes and odd spaces.
    try { data = JSON.parse(clean.replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, ' ')); }
    catch { throw new Error(clean.startsWith('{') ? "Part of that file is missing or changed. Copy or save the whole file again." : "That isn't a Spending & Points settings or backup file."); }
  }
  if (data?.kind === 'spending-points-backup' && data.state) {
    for (const k of arrays) if (data.state[k] !== undefined && !Array.isArray(data.state[k])) throw new Error('That backup looks damaged.');
    return { kind: 'backup', state: { ...freshState(), ...data.state }, saved: data.saved };
  }
  if (data?.kind === 'spending-points-settings') return { kind: 'settings', data };
  throw new Error("That isn't a Spending & Points settings or backup file.");
}

// Replaces setup only. Purchases and goals stay.
export function applySettings(state, d) {
  for (const k of ['cards', 'programs', 'rules']) if (Array.isArray(d[k])) state[k] = structuredClone(d[k]);
  for (const k of ['bonusMode', 'bonusCard', 'bonusBy', 'nearby']) if (d[k] !== undefined) state[k] = d[k];
  if (Array.isArray(d.quarters)) for (const q of d.quarters) {
    state.quarters = [...state.quarters.filter(x => x.start !== q.start), { id: uid(), ...q }];
  }
  if (Array.isArray(d.budgets)) {
    const next = d.budgets.map(b => {
      const id = b.id || DEFAULT_BUDGETS.find(x => x.name === b.name)?.id || uid();
      return { id, name: b.name, emoji: b.emoji || '🏷️', limits: [{ from: '0000-00', amount: b.limit ?? null }], overrides: {}, soft: !!b.soft, items: (b.items || []).map(i => ({ id: uid(), per: 'month', ...i })), archived: false };
    });
    // Keep any category that already holds purchases.
    const kept = state.budgets.filter(b => !next.some(n => n.id === b.id) && state.purchases.some(p => p.budget === b.id));
    state.budgets = [...next, ...kept];
  }
  if (Array.isArray(d.buckets)) for (const b of d.buckets) {
    const old = state.buckets.find(x => x.name === b.name);
    if (old) { if (b.deposit != null) old.deposit = b.deposit; } else state.buckets.push({ id: b.id || uid(), name: b.name, deposit: b.deposit ?? null });
  }
  return state;
}
