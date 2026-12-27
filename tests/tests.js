// Runs in the browser: open /tests/ on the site or the local preview.
import { freshState } from '../js/data.js';
import * as E from '../js/engine.js';
import * as I from '../js/importer.js';
import * as X from '../js/exporter.js';
import { readPlaces } from '../js/near.js';

const Q4 = { id: 'q4', start: '2026-10-01', end: '2026-12-31', text: 'Grocery stores (excluding Walmart & Target), Dining, American Red Cross', activated: true };
const LOCAL = [
  { name: 'Harmons', cat: 'grocery' }, { name: 'Cafe Rio', cat: 'dining' }, { name: 'Swig', cat: 'dining' },
  { name: 'Holiday', cat: 'gas', wholeOnly: true, also: ['holiday station'] },
];
const DEC = '2026-12-10', FEB = '2027-02-10', NOV = '2026-11-10';

// Same shape as the real setup: two Chase cards, one credit-union Visa with a
// dated promo, and a debit card. Values are examples.
function setup({ bonus = false, quarter = true, purchases = [] } = {}) {
  const s = freshState();
  s.bonusMode = bonus;
  s.quarters = quarter ? [{ ...Q4 }] : [];
  s.rules = structuredClone(LOCAL);
  s.programs.push({ id: 'cu', name: 'CU points', cents: 0.7 });
  s.cards.splice(2, 0, { id: 'cuvisa', name: 'CU Visa', short: 'CU Visa', network: 'Visa', unit: 'x', program: 'cu', base: 1, foreignFee: null, csv: 'bank', rates: [], promos: [{ name: 'Holiday promo', start: '2026-11-01', end: '2027-01-03', extra: 2 }] });
  s.purchases = purchases;
  return s;
}
const buy = o => ({ id: E.uid(), date: DEC, amount: 10, merchant: '', note: '', type: 'other', budget: null, card: 'flex', reimbursed: false, business: false, source: 'manual', ...o });
const pickFor = (text, s, date = DEC, extra = {}) => { const r = E.ask(text, s, { date, ...extra }).places[0].rec.best; return `${r.card.id} ${r.rate}`; };

const results = [];
let group = '';
const describe = (name, fn) => { group = name; fn(); };
const test = (name, fn) => {
  try { const detail = fn(); results.push({ group, name, ok: true, detail }); }
  catch (e) { results.push({ group, name, ok: false, detail: e.message }); }
};
const is = (got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`Expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); return typeof got === 'object' ? '' : String(got); };

const cases = [
  // [what, text, date, quarter on?, normal answer, bonus answer]
  ['Chevron gas', 'Chevron', DEC, true, 'sapphire 3x', 'sapphire 3x'],
  ['Cafe Rio, dining in the 5% quarter', 'Cafe Rio', DEC, true, 'flex 5%', 'sapphire 3x'],
  ['Cafe Rio, no quarter (3x tie goes to Sapphire)', 'Cafe Rio', FEB, false, 'sapphire 3x', 'sapphire 3x'],
  ['Harmons, active grocery quarter', 'Harmons', DEC, true, 'flex 5%', 'sapphire 1x'],
  ['Harmons, no quarter, holiday promo on', 'Harmons', DEC, false, 'cuvisa 3x', 'sapphire 1x'],
  ['Harmons, no quarter, promo over', 'Harmons', FEB, false, 'sapphire 1x', 'sapphire 1x'],
  ['Walmart is not a grocery store (promo on)', 'Walmart', DEC, true, 'cuvisa 3x', 'sapphire 1x'],
  ['Walmart after the promo', 'Walmart', FEB, false, 'sapphire 1x', 'sapphire 1x'],
  ['Target is not a grocery store', 'Target', DEC, true, 'cuvisa 3x', 'sapphire 1x'],
  ['Amazon (promo on)', 'Amazon', DEC, true, 'cuvisa 3x', 'sapphire 1x'],
  ['Amazon after the promo', 'Amazon', FEB, false, 'sapphire 1x', 'sapphire 1x'],
  ['Lyft ride', 'Lyft', DEC, true, 'sapphire 5x', 'sapphire 5x'],
  ['Lyft after Sep 30, 2027 is normal travel', 'Lyft', '2027-10-01', false, 'sapphire 2x', 'sapphire 2x'],
  ['Hotel through Chase Travel (5x tie)', 'hotel through chase travel', DEC, true, 'sapphire 5x', 'sapphire 5x'],
  ['Hotel booked directly, promo on (2.1¢ beats 2.0¢)', 'Marriott', DEC, true, 'cuvisa 3x', 'sapphire 2x'],
  ['Hotel booked directly, promo over', 'Marriott', FEB, false, 'sapphire 2x', 'sapphire 2x'],
  ['International purchase', 'souvenirs in Mexico', DEC, true, 'sapphire 1x', 'sapphire 1x'],
  ['International dinner, even in the 5% quarter', 'dinner in Mexico', DEC, true, 'sapphire 3x', 'sapphire 3x'],
  ['Netflix', 'Netflix', DEC, true, 'sapphire 3x', 'sapphire 3x'],
  ['Walgreens drugstore', 'Walgreens', FEB, false, 'flex 3%', 'sapphire 1x'],
  ['American Red Cross (named in the quarter)', 'American Red Cross', DEC, true, 'flex 5%', 'sapphire 1x'],
  ['Costco does not take Mastercard', 'Costco', FEB, false, 'sapphire 1x', 'sapphire 1x'],
];
describe('Bonus Mode OFF', () => { for (const [n, text, date, quarter, want] of cases) test(n, () => is(pickFor(text, setup({ quarter }), date), want)); });
describe('Bonus Mode ON', () => {
  for (const [n, text, date, quarter, , want] of cases) test(n, () => is(pickFor(text, setup({ quarter, bonus: true }), date), want));
  test('Shows what you would normally use', () => is(E.ask('Harmons', setup({ bonus: true }), { date: DEC }).places[0].rec.normally, "Normally: Flex 5%. You're choosing the bonus."));
});

describe('Flex 5% quarter and cap', () => {
  const full = [buy({ date: NOV, amount: 1500, merchant: 'Harmons', type: 'grocery' })];
  test('Harmons after the $1,500 cap', () => is(pickFor('Harmons', setup({ purchases: full })), 'cuvisa 3x'));
  test('Harmons after the cap, promo over: Flex is not picked', () => { const s = setup({ purchases: full }); s.cards.find(c => c.id === 'cuvisa').promos = []; return is(pickFor('Harmons', s), 'sapphire 1x'); });
  test('Says the cap is reached', () => is(E.ask('Harmons', setup({ purchases: full }), { date: DEC }).places[0].rec.notes, ['Flex 5% cap reached.']));
  test('Dining after the cap is a 3x tie: Sapphire', () => is(pickFor('Cafe Rio', setup({ purchases: full })), 'sapphire 3x'));
  test('Not activated means no 5%', () => { const s = setup(); s.quarters[0].activated = false; return is(pickFor('Cafe Rio', s), 'sapphire 3x'); });
  test('Other cards and Walmart do not use the cap', () => { const s = setup({ purchases: [buy({ amount: 200, merchant: 'Harmons', type: 'grocery', card: 'sapphire' }), buy({ amount: 200, merchant: 'Walmart', type: 'bigbox' }), buy({ amount: 40, merchant: 'Harmons', type: 'grocery' })] }); return is(E.capUsed(s, s.cards[1], s.quarters[0]), 40); });
  test('A purchase that crosses the cap earns 5% only on the first part', () => { const s = setup({ purchases: [buy({ date: NOV, amount: 1450, merchant: 'Harmons', type: 'grocery' })] }); const r = E.recommend({ type: 'grocery', date: DEC, amount: 100 }, s).ranked.find(x => x.card.id === 'flex'); return is(r.x, 3); });
  test('Banner when the new quarter is empty', () => is(E.quarterNotice(setup(), '2027-01-02'), "Enter this quarter's Flex 5% categories."));
  test('No banner when the quarter is set', () => is(E.quarterNotice(setup(), DEC), null));
  test('Debit is never recommended', () => is(E.recommend({ type: 'other', date: DEC }, setup()).ranked.some(r => r.card.id === 'debit'), false));
  test('Promo ends after Jan 3, 2027', () => is([pickFor('Walmart', setup(), '2027-01-03'), pickFor('Walmart', setup(), '2027-01-04')], ['cuvisa 3x', 'sapphire 1x']));
});

describe('"I want to buy…"', () => {
  test('Ski boots lists three places', () => is(E.ask('ski boots', setup()).places.map(p => p.label), ['Online store', 'Sporting goods store', 'Amazon']));
  test('"holiday gifts" is not the gas station', () => is(E.ask('holiday gifts', setup()).places.length, 3));
  test('"Holiday" alone is the gas station', () => is(E.ask('Holiday', setup()).title, 'Holiday'));
  test('Unknown things ask for a category', () => is(E.ask('zzqx', setup()).known, false));
  test('Amazon gift card tip in a grocery quarter', () => is(E.tipsFor({ type: 'online', merchant: 'Amazon', date: DEC }, setup()).length, 1));
  test('No Amazon tip in Bonus Mode', () => is(E.tipsFor({ type: 'online', merchant: 'Amazon', date: DEC }, setup({ bonus: true })).length, 0));
});

describe('Budget rings', () => {
  test('A reimbursed purchase uses the cap but not the ring', () => {
    const s = setup({ purchases: [buy({ amount: 80, merchant: 'Harmons', type: 'grocery', budget: 'home', reimbursed: true }), buy({ amount: 20, merchant: 'Harmons', type: 'grocery', budget: 'home' })] });
    return is([E.capUsed(s, s.cards[1], s.quarters[0]), E.spentIn(s, 'home', '2026-12')], [100, 20]);
  });
  test('Colors: under 80%, 80 to 100%, over', () => is([79, 80, 100, 100.01].map(n => E.ringStatus(n, 100).level), ['ok', 'near', 'near', 'over']));
  test('New month starts at zero', () => is(E.spentIn(setup({ purchases: [buy({ budget: 'eat' })] }), 'eat', '2027-01'), 0));
  test('"This month only" goes back next month', () => { const s = setup(); E.changeLimit(s, 'eat', { amount: 100, reason: 'start', scope: 'ongoing', month: '2026-11' }); E.changeLimit(s, 'eat', { amount: 150, reason: 'party', scope: 'month', month: '2026-12' }); const b = s.budgets[0]; return is([E.limitIn(b, '2026-11'), E.limitIn(b, '2026-12'), E.limitIn(b, '2027-01'), s.limitChanges.length], [100, 150, 100, 2]); });
  test('"From now on" leaves past months alone', () => { const s = setup(); E.changeLimit(s, 'eat', { amount: 100, reason: 'a', scope: 'ongoing', month: '2026-10' }); E.changeLimit(s, 'eat', { amount: 90, reason: 'b', scope: 'ongoing', month: '2026-12' }); return is([E.limitIn(s.budgets[0], '2026-11'), E.limitIn(s.budgets[0], '2027-03')], [100, 90]); });
  test('A reason is required', () => { try { E.changeLimit(setup(), 'eat', { amount: 5, reason: ' ', scope: 'month' }); } catch { return 'refused'; } throw new Error('It was allowed'); });
  test('Items add up, yearly ÷ 12', () => is(E.itemsTotal([{ amount: 10, per: 'month' }, { amount: 36, per: 'year' }]), 13));
  test('Suggested limit averages the last 3 months', () => is(E.suggestLimit(setup({ purchases: [['2026-09-05', 30], ['2026-10-05', 60], ['2026-11-05', 90], ['2026-12-05', 999]].map(([date, amount]) => buy({ date, amount, budget: 'eat' })) }), 'eat', DEC), { average: 60, months: 3 }));
});

const CHASE = `Transaction Date,Post Date,Description,Category,Type,Amount,Memo
12/11/2026,12/12/2026,CAFE RIO 0042,Food & Drink,Sale,-14.52,
12/14/2026,12/15/2026,HARMONS GROCERY,Groceries,Sale,-61.10,
12/15/2026,12/16/2026,"ZED'S WIDGETS, LLC",Shopping,Sale,-20.00,
12/16/2026,12/16/2026,Payment Thank You-Mobile,,Payment,300.00,
12/17/2026,12/18/2026,AMZN Mktp US,Shopping,Return,9.99,
`;
const UNION = `Account Name: Checking
Account Number,Transaction Number,Date,Description,Memo,Amount Debit,Amount Credit,Balance
000123456789,1,12/10/2026,Point Of Sale Withdrawal,SWIG 1234567,-5.25,,100.00
000123456789,2,12/11/2026,Withdrawal Transfer To Share 0002,,-50.00,,50.00
000123456789,3,12/12/2026,ACH Withdrawal CHASE CREDIT CRD,EPAY,-300.00,,10.00
000123456789,4,12/13/2026,ACH Withdrawal VENMO PAYMENT 1029384756,,-12.00,,10.00
000123456789,5,12/14/2026,Deposit,Payroll,,900.00,910.00
`;
describe('Bank CSV import', () => {
  test('Spots each bank', () => is([I.readBankCsv(CHASE).bank, I.readBankCsv(UNION).bank], ['chase', 'bank']));
  test('Skips the one already logged by hand', () => {
    const s = setup({ purchases: [buy({ date: '2026-12-10', amount: 14.52, merchant: 'cafe rio', type: 'dining', budget: 'eat' })] });
    const plan = I.planImport(I.readBankCsv(CHASE), 'flex', s); const added = I.applyImport(plan, s);
    return is([plan.duplicates.length, plan.duplicates[0].sure, added.map(p => p.merchant), s.purchases.filter(p => p.amount === 14.52).length], [1, true, ['Harmons', "ZED'S WIDGETS, LLC"], 1]);
  });
  test('4 days apart is not a duplicate', () => is(I.planImport(I.readBankCsv(CHASE), 'flex', setup({ purchases: [buy({ date: '2026-12-07', amount: 14.52, merchant: 'Cafe Rio' })] })).duplicates.length, 0));
  test('Same amount at a different store is shown, but kept', () => { const d = I.planImport(I.readBankCsv(CHASE), 'flex', setup({ purchases: [buy({ date: '2026-12-11', amount: 14.52, merchant: 'Chevron' })] })).duplicates[0]; return is([d.sure, d.take], [false, true]); });
  test('Two equal purchases, one logged: only one is skipped', () => {
    const s = setup({ purchases: [buy({ date: '2026-12-11', amount: 14.52, merchant: 'Cafe Rio' })] });
    const plan = I.planImport(I.readBankCsv(CHASE.replace('12/14/2026', '12/11/2026,12/12/2026,CAFE RIO 0042,Food & Drink,Sale,-14.52,\n12/14/2026')), 'flex', s);
    return is([plan.duplicates.length, plan.ready.filter(r => r.merchant === 'Cafe Rio').length], [1, 1]);
  });
  test('Importing the same file twice adds nothing', () => { const s = setup(); const f = I.readBankCsv(CHASE); I.applyImport(I.planImport(f, 'flex', s), s); const again = I.planImport(f, 'flex', s); return is([again.ready.length, again.already.length], [0, 3]); });
  test('Skips payments and refunds', () => is(I.planImport(I.readBankCsv(CHASE), 'flex', setup()).skipped.map(x => x.reason), ['Card payment', 'Refund']));
  test('Skips transfers, card payments and deposits; keeps Venmo', () => { const p = I.planImport(I.readBankCsv(UNION), 'debit', setup()); return is([p.ready.map(r => r.merchant), p.skipped.map(x => x.reason), p.ready.every(r => r.card === 'debit')], [['Swig', 'Venmo'], ['Transfer', 'Card payment', 'Money in'], true]); });
  test('No account or reference numbers are kept', () => is(/\d{4,}/.test(JSON.stringify(I.readBankCsv(UNION).lines).replace(/2026/g, '')), false));
  test('Unknown stores wait for a category, then are remembered', () => {
    const s = setup(); I.applyImport(I.planImport(I.readBankCsv(CHASE), 'flex', s), s);
    const p = E.uncategorized(s)[0]; const before = p.merchant; p.budget = 'fun'; p.type = 'online'; I.learnStore(s, p);
    const next = I.planImport(I.readBankCsv(CHASE.replaceAll('12/15/2026', '12/25/2026')), 'flex', s).ready.find(r => /ZED/.test(r.merchant));
    return is([before, next.budget, next.type], ["ZED'S WIDGETS, LLC", 'fun', 'online']);
  });
  test('A file that is not a bank CSV is refused', () => is(I.readBankCsv('a,b\n1,2'), null));
});

// A combined list with a Card column, in a layout that is not Chase's own.
const MIXED = `Date,Merchant,Amount,Card
12/11/2026,Cafe Rio,-14.52,Chase Freedom Flex
12/12/2026,Harmons,-61.10,Freedom Flex
12/13/2026,Swig,-5.25,Flex
12/14/2026,Chevron,-40.00,CU Visa
12/15/2026,Target,-22.00,
`;
describe('Which card an import goes to', () => {
  const cards = setup().cards, named = t => I.matchCard(t, cards)?.id ?? null;
  const cardsOf = plan => plan.ready.map(r => r.card);
  test('Chase Freedom Flex rows are saved to the Flex', () => {
    const s = setup(), file = I.readBankCsv(MIXED.split('\n').slice(0, 4).join('\n'));
    const added = I.applyImport(I.planImport(file, I.guessCard(file, s.cards), s), s);
    return is([added.length, s.purchases.map(p => p.card)], [3, ['flex', 'flex', 'flex']]);
  });
  test('Flex rows stay on the Flex even if another card is picked', () => is(cardsOf(I.planImport(I.readBankCsv(MIXED), 'debit', setup())), ['flex', 'flex', 'flex', 'cuvisa', 'debit']));
  test('One card can replace them all', () => is(cardsOf(I.planImport(I.readBankCsv(MIXED), 'sapphire', setup(), false, true)), Array(5).fill('sapphire')));
  test('Rows without a card stay blank until one is picked', () => is(cardsOf(I.planImport(I.readBankCsv(MIXED), '', setup())).at(-1), ''));
  test('Different ways to write a card', () => is(['Chase Freedom Flex', 'freedom flex', 'FLEX', 'Chase Flex', 'Freedom Flex®', 'FreedomFlex', 'Chase Freedom Flex Mastercard', 'Flex ending in 1234'].map(t => I.matchCard(I.cleanText(t), cards)?.id), Array(8).fill('flex')));
  test('Other cards match too', () => is(['Sapphire', 'Chase Sapphire Preferred', 'CU Visa', 'Debit'].map(named), ['sapphire', 'sapphire', 'cuvisa', 'debit']));
  test('Unclear or unknown names are not guessed', () => is(['Chase', 'Visa', 'Sapphire Reserve', 'Freedom Unlimited', ''].map(named), [null, null, null, null, null]));
  test('A card added later is matched', () => is(I.matchCard('Unlimited', [...cards, { id: 'new', name: 'Chase Freedom Unlimited', short: 'Unlimited', network: 'Visa' }]).id, 'new'));
  test('Chase and credit union files start on a fitting card', () => is([CHASE, UNION, MIXED].map(t => I.guessCard(I.readBankCsv(t), cards)), ['sapphire', 'debit', '']));
  test('No starting card when the file names one the app lacks', () => is(I.guessCard(I.readBankCsv(CHASE.replace('Memo', 'Card').replace('-14.52,', '-14.52,Sapphire Reserve')), cards), ''));
  test('Card numbers in a Card column are not kept', () => { const f = I.readBankCsv(MIXED.replaceAll('Flex', '4111-1111-1111-1234')); return is(/\d{4}/.test(f.lines.map(l => l.cardText).join()), false); });
  test('A duplicate without a card keeps the card you logged', () => { const s = setup({ purchases: [buy({ date: '2026-12-15', amount: 22, merchant: 'Target', card: 'sapphire' })] }); I.applyImport(I.planImport(I.readBankCsv(MIXED), '', s), s); return is(s.purchases[0].card, 'sapphire'); });
});

describe('Near you', () => {
  test('Nearest three named places, closest first, with the right type', () => is(readPlaces([
    { lat: 40.001, lon: -100, tags: { name: 'Chevron', amenity: 'fuel' } }, { lat: 40.0001, lon: -100, tags: { name: 'Bob', amenity: 'cafe' } },
    { center: { lat: 40.0005, lon: -100 }, tags: { name: 'Walmart Supercenter', shop: 'supermarket' } }, { lat: 40.002, lon: -100, tags: { name: 'Far', shop: 'x' } }, { lat: 40, lon: -100, tags: {} },
  ], { lat: 40, lon: -100 }, setup()).map(p => p.type), ['dining', 'bigbox', 'gas']));
});

describe('Goals', () => {
  const goal = o => ({ id: 'g', name: 'Laptop', target: 1200, created: '2026-01-01', date: '2027-01-01', startSaved: 0, bucket: 'b', adds: [{ date: '2026-01-02', amount: 600 }], ...o });
  test('Monthly amount needed', () => is(E.goalStatus(goal(), '2026-07-02').monthly, 99.8));
  test('On track and behind', () => is([E.goalStatus(goal(), '2026-07-01').badge, E.goalStatus(goal(), '2026-10-01').badge], ['on', 'behind']));
  test('No date: no monthly amount', () => is(E.goalStatus(goal({ date: null })).monthly, null));
  test('Warns when a bucket is short', () => { const s = setup(); s.buckets = [{ id: 'b', name: 'Wants', deposit: 50 }]; s.goals = [goal()]; return is(E.goalsOverview(s, '2026-07-02').rows[0].short, 49.8); });
});

describe('Exports and backup', () => {
  const s = setup({ purchases: [buy({ amount: 30, merchant: '=EVIL()', budget: 'eat', business: true, note: 'a, "b"' }), buy({ amount: 70, merchant: 'Harmons', type: 'grocery', budget: 'home', reimbursed: true })] });
  test('Summary keeps reimbursed apart', () => { const t = X.monthlySummary(s, '2026-12').text; return is([/My spending: \$30\.00/.test(t), /REIMBURSED \(not in my spending\): \$70\.00/.test(t), /5% CAP: \$70\.00 of \$1,500\.00/.test(t)], [true, true, true]); });
  test('Business CSV is safe and complete', () => is(X.businessCsv(s, 2026).csv, 'Date,Merchant,Amount,Category,Note\r\n2026-12-10,\'=EVIL(),30,Eating out,"a, ""b"""\r\n'));
  test('Backup comes back the same', () => is(X.readAppFile(X.backupJson(s)).state.purchases, s.purchases));
  test('Settings file keeps purchases', () => { const c = structuredClone(s); X.applySettings(c, { budgets: [{ id: 'eat', name: 'Eating out', limit: 100 }] }); return is([c.purchases.length, E.limitIn(c.budgets[0], '2026-12'), c.budgets.some(b => b.id === 'home')], [2, 100, true]); });
});

const asks = async (name, fn) => { try { const d = await fn(); results.push({ group: 'Picking and pasting files', name, ok: true, detail: d }); } catch (e) { results.push({ group: 'Picking and pasting files', name, ok: false, detail: e.message }); } };
const refusal = async parts => { try { await I.readTextFile(new File(parts, 'x')); } catch (e) { return e.message; } return 'accepted'; };
await asks('A CSV is read whatever its name or type', async () => is(I.readBankCsv(await I.readTextFile(new File([CHASE], 'activity', { type: 'application/octet-stream' }))).lines.length, 5));
await asks('A UTF-16 CSV is read', async () => is(I.readBankCsv(await I.readTextFile(new File([new Uint8Array([255, 254]), new Uint8Array(Uint16Array.from(CHASE, c => c.charCodeAt(0)).buffer)], 'x'))).lines.length, 5));
await asks('PDF, Excel, photo and empty files get a clear message', async () => is([/PDF/.test(await refusal(['%PDF-1.7'])), /Excel/.test(await refusal(['PK\x03\x04'])), /isn't text/.test(await refusal([new Uint8Array([255, 216, 0, 1])])), /empty/.test(await refusal([]))], [true, true, true, true]));
await asks("A file the phone can't open gets a clear message", async () => { try { await I.readTextFile({ arrayBuffer: () => Promise.reject(new Error('x')) }); } catch (e) { return is(/iCloud/.test(e.message), true); } throw new Error('It was accepted'); });
await asks('Pasted columns with tabs work', () => is(I.readBankCsv('Transaction Date\tPost Date\tDescription\tCategory\tType\tAmount\n12/11/2026\t12/12/2026\tCAFE, RIO\tFood\tSale\t-14.52').lines[0].amount, -14.52));
await asks('Pasted settings with curly quotes work', () => is(X.readAppFile('\u201Ckind\u201D'.replace(/^/, '{') + ':\u201Cspending-points-settings\u201D}').kind, 'settings'));
await asks('Cut-off settings text is explained', () => { try { X.readAppFile('{"kind": "spending'); } catch (e) { return is(/missing/.test(e.message), true); } throw new Error('It was accepted'); });

/* ---------- show results ---------- */
const failed = results.filter(r => !r.ok).length;
document.title = failed ? `${failed} failed` : `${results.length} passed`;
const esc = t => String(t ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
document.querySelector('main').innerHTML = `<h1>${failed ? `❌ ${failed} of ${results.length} tests failed` : `✅ All ${results.length} tests passed`}</h1>` +
  [...new Set(results.map(r => r.group))].map(g => `<h2>${esc(g)}</h2><ul>${results.filter(r => r.group === g).map(r => `<li>${r.ok ? '✅' : '❌'} ${esc(r.name)} <span>${esc(r.detail)}</span></li>`).join('')}</ul>`).join('');
window.testResults = { total: results.length, failed, failures: results.filter(r => !r.ok) };
