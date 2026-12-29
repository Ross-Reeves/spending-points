import * as E from './engine.js';
import { app, actions } from './core.js';
import { esc, num, usd, chev, openSheet, toast, importSheet, shareFiles, confirmSheet } from './ui.js';
import { monthlySummary, businessCsv, backupJson, readAppFile, applySettings, monthName } from './exporter.js';
import { readTextFile } from './importer.js';
import { BENEFITS, BOOST } from './data.js';
import { plastic, typeOptions, budgetOptions } from './app.js';

const S = () => app.state;
const row = (act, label, detail = '', data = '') => `<button class="item" data-act="${act}" ${data}><span class="grow">${esc(label)}</span><span class="soft small">${esc(detail)}</span>${chev}</button>`;
const option = (v, label, chosen) => `<option value="${esc(v)}" ${String(v) === String(chosen) ? 'selected' : ''}>${esc(label)}</option>`;
const err = sh => (sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : '');
const field = (key, label, value, extra = '') => `<div class="item"><label for="s-${key}">${label}</label><input id="s-${key}" data-bind="${key}" value="${esc(value)}" ${extra}></div>`;
const points = v => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : null; };

actions.settings = () => openSheet({
  title: 'Settings', tall: true, closeLabel: 'Done',
  body: () => {
    const s = S();
    return `<div class="section" style="margin-top:0"><h3>Cards and points</h3></div><div class="list">${s.cards.map(c => `<button class="item" data-act="card" data-id="${esc(c.id)}">${plastic(c, true)}<span class="grow">${esc(c.name)}</span>${chev}</button>`).join('')}
        ${row('card', 'Add a card')}${s.cards.some(c => c.rotating) ? row('quarters', 'Quarterly 5x categories', E.quarterNotice(s) ? 'Needs an update' : 'Up to date') : ''}${row('values', 'Point values')}${s.cards.some(c => c.id === 'sapphire') ? row('benefits', 'Sapphire benefits') : ''}</div>
      <div class="section"><h3>Budget and goals</h3></div><div class="list">${row('budgets', 'Budget categories', s.budgets.filter(b => !b.archived).length)}${row('buckets', 'Savings buckets', s.buckets.length)}${row('rules', 'Stores and keywords')}</div>
      <div class="section"><h3>Exports</h3></div><div class="list">${row('exportMonth', 'Monthly summary')}${row('exportBusiness', 'Business purchases for taxes')}</div>
      <div class="section"><h3>Your data</h3></div><div class="list">${row('backup', 'Save a backup', s.lastBackup ? `Last: ${s.lastBackup}` : 'Never')}${row('importFile', 'Import settings or a backup')}${row('clearPurchases', 'Clear purchases')}</div>
      <p class="hint">Your data stays on this phone. If you delete the app, it's gone, so save a backup to Files each month.</p>
      <div class="list"><label class="item"><span class="grow">Suggest nearby stores<br><span class="small soft">Sends your rough location to a public OpenStreetMap server.</span></span><input type="checkbox" class="sw" data-bind="nearby" ${s.nearby ? 'checked' : ''}></label></div>`;
  },
  onInput: (k, d) => { S().nearby = d.nearby; app.commit(); },
});

/* ---------- Sapphire benefits ---------- */
actions.benefits = () => openSheet({
  title: 'Sapphire benefits', tall: true, draft: { by: S().bonusBy || '' },
  body: d => `<div class="list">${BENEFITS.map(b => `<div class="item"><span class="grow">${esc(b.text)}${b.note ? `<br><span class="small soft">${esc(b.note)}</span>` : ''}</span></div>`).join('')}</div>
    <div class="section"><h3>Points Boost</h3></div><p class="card">${esc(BOOST.text)}</p>
    <div class="section"><h3>Welcome bonus</h3></div><p class="card">${esc(E.welcomeText(S()))}</p>
    <div class="list">${field('by', 'Spend it by', d.by, 'type="date"')}</div><p class="hint">Your deadline is in the Chase app. Check there for full terms on these benefits too.</p>`,
  save: (d, sh) => { S().bonusBy = d.by || null; sh.close(); app.commit(); toast('Saved'); },
});

/* ---------- cards ---------- */
// Opened from Settings, or from the import card picker with a bank type and a
// function to run with the new card's id.
actions.card = ({ id, csv, onAdded }) => {
  const old = id && E.cardOf(S(), id);
  openSheet({
    title: old ? old.short : 'New card', tall: true,
    draft: old ? structuredClone(old) : { name: '', short: '', color: '#3a6b5c', network: 'Visa', program: 'chase', base: 1, foreignFee: null, csv: csv || 'bank', rates: [], promos: [] },
    body: (d, sh) => `${err(sh)}<div class="list">${field('name', 'Name', d.name, 'placeholder="Card name. No numbers."')}${field('short', 'Short name', d.short)}
        ${field('base', 'Points on everything', d.base, 'inputmode="decimal"')}
        <div class="item"><label for="s-prog">Points type</label><select id="s-prog" data-bind="program">${S().programs.map(p => option(p.id, p.name, d.program)).join('')}</select></div>
        <div class="item"><label for="s-fee">Foreign fee</label><select id="s-fee" data-bind="foreignFee">${option('', "Don't know", d.foreignFee ?? '')}${option('0', 'None', d.foreignFee ?? '')}${option('3', 'About 3%', d.foreignFee ?? '')}</select></div>
        <div class="item"><label for="s-net">Network</label><select id="s-net" data-bind="network">${['Visa', 'Mastercard', 'American Express', 'Discover'].map(n => option(n, n, d.network)).join('')}</select></div>
        <div class="item"><label for="s-csv">Bank file from</label><select id="s-csv" data-bind="csv">${option('chase', 'Chase', d.csv)}${option('bank', 'Another bank', d.csv)}</select></div>
        <label class="item"><span class="grow">Never recommend</span><input type="checkbox" class="sw" data-bind="never" ${d.never ? 'checked' : ''}></label></div>
      <div class="section"><h3>Bonus rates</h3></div><div class="list">${d.rates.map((r, i) => `<div class="item" style="flex-wrap:wrap"><select style="text-align:left;text-align-last:left" data-bind="rates.${i}.type" aria-label="Store type">${typeOptions(r.type)}</select><input style="flex:0 0 52px" inputmode="decimal" data-bind="rates.${i}.x" aria-label="Points per dollar" value="${esc(r.x)}"><span class="soft">x</span><button class="icon-btn over-text" style="margin-right:-12px" data-act="dropRate" data-n="${i}" aria-label="Remove">✕</button>${r.until ? `<span class="small soft" style="width:100%;display:flex;align-items:center">Until <input type="date" data-bind="rates.${i}.until" aria-label="Ends" value="${esc(r.until)}" style="border:0;background:none;margin-left:auto;min-height:36px"></span>` : ''}</div>`).join('')}<button class="item" style="color:var(--blue)" data-act="addRate">Add a rate</button></div>
      <div class="section"><h3>Promotions</h3></div>${d.promos.map((p, i) => `<div class="list"><div class="item"><label for="pn${i}">Name</label><input id="pn${i}" data-bind="promos.${i}.name" value="${esc(p.name)}"></div><div class="item"><label for="px${i}">Extra points per $1</label><input id="px${i}" inputmode="decimal" data-bind="promos.${i}.extra" value="${esc(p.extra)}"></div><div class="item"><label for="ps${i}">Starts</label><input id="ps${i}" type="date" data-bind="promos.${i}.start" value="${esc(p.start)}"></div><div class="item"><label for="pe${i}">Ends</label><input id="pe${i}" type="date" data-bind="promos.${i}.end" value="${esc(p.end)}"></div><button class="item over-text" data-act="dropPromo" data-n="${i}">Remove promotion</button></div>`).join('')}
      <button class="btn quiet" data-act="addPromo" style="margin-bottom:16px">Add a promotion</button>
      ${old ? '<button class="btn danger card" data-act="dropCard">Delete card</button>' : ''}`,
    acts: {
      addRate: (_, sh) => { sh.draft.rates.push({ type: 'dining', x: 2 }); sh.refresh(); },
      dropRate: ({ n }, sh) => { sh.draft.rates.splice(+n, 1); sh.refresh(); },
      addPromo: (_, sh) => { sh.draft.promos.push({ name: 'Promotion', extra: 1, start: E.today(), end: E.today() }); sh.refresh(); },
      dropPromo: ({ n }, sh) => { sh.draft.promos.splice(+n, 1); sh.refresh(); },
      dropCard: async (_, sh) => {
        const n = S().purchases.filter(p => p.card === id).length;
        if (n) return sh.fail(`${n} purchase${n > 1 ? 's use' : ' uses'} this card, so it can't be deleted. Turn on Never recommend instead.`);
        if (!await confirmSheet('Delete card?', `${old.name} will be removed from the app.`, 'Delete card', true)) return;
        S().cards = S().cards.filter(c => c.id !== id); sh.close(); app.commit();
      },
    },
    save: (d, sh) => {
      if (/\d{4,}/.test((d.name + d.short).replace(/[\s-]/g, ''))) return sh.fail("Leave card numbers out. A name is enough.");
      if (!d.name.trim()) return sh.fail('Give the card a name.');
      const c = { ...d, name: d.name.trim(), short: d.short.trim() || d.name.trim(), base: points(d.base), foreignFee: d.foreignFee === '' || d.foreignFee == null ? null : +d.foreignFee,
        rates: d.rates.map(r => ({ ...r, x: points(r.x) })), promos: d.promos.map(p => ({ ...p, extra: points(p.extra) })) };
      if (c.base == null || c.rates.some(r => r.x == null) || c.promos.some(p => p.extra == null)) return sh.fail('Every rate needs a number.');
      if (c.promos.some(p => !p.start || !p.end || p.end < p.start)) return sh.fail('A promotion needs a start date and a later end date.');
      const newId = old ? id : E.uid();
      if (old) S().cards = S().cards.map(x => (x.id === id ? c : x)); else S().cards.push({ ...c, id: newId });
      sh.close(); app.commit(); onAdded?.(newId); toast('Saved');
    },
  });
};

actions.values = () => openSheet({
  title: 'Point values', draft: { list: structuredClone(S().programs.filter(p => p.id !== 'none')) },
  body: (d, sh) => `${err(sh)}<div class="list">${d.list.map((p, i) => `<div class="item"><input style="text-align:left" data-bind="list.${i}.name" aria-label="Name" value="${esc(p.name)}"><input style="flex:0 0 64px" inputmode="decimal" data-bind="list.${i}.cents" aria-label="Cents per point" value="${esc(p.cents)}"><span class="soft">¢ each</span></div>`).join('')}<button class="item" style="color:var(--blue)" data-act="add">Add a points type</button></div><p class="hint">How much one point is worth in cents. Chase points are 1¢ as cash.</p>`,
  acts: { add: (_, sh) => { sh.draft.list.push({ id: E.uid(), name: 'New points', cents: 1 }); sh.refresh(); } },
  save: (d, sh) => {
    const list = d.list.map(p => ({ ...p, cents: points(p.cents) }));
    if (list.some(p => p.cents == null || !p.name.trim())) return sh.fail('Each one needs a name and a number.');
    S().programs = [...list, ...S().programs.filter(p => p.id === 'none')]; sh.close(); app.commit(); toast('Saved');
  },
});

/* ---------- quarterly 5% ---------- */
actions.quarters = () => {
  const s = S(), card = s.cards.find(c => c.rotating); if (!card) return;
  const now = E.quarterDates(E.today()), next = E.quarterDates(E.isoDate(new Date(E.toDate(now.end).getTime() + 2 * 86400000)));
  const get = q => ({ ...(s.quarters.find(x => x.start <= q.end && x.end >= q.start) || { id: E.uid(), start: q.start, end: q.end, text: '', activated: false }), label: q.label });
  openSheet({
    title: `${card.short} ${card.rotating.x}x categories`, tall: true, draft: { list: [get(now), get(next)] },
    body: (d, sh) => `${err(sh)}${d.list.map((q, i) => `<div class="section" ${i ? '' : 'style="margin-top:0"'}><h2>${q.label}</h2><span class="small soft">${i ? 'Next' : 'Now'}</span></div>
      <div class="list"><div class="item"><textarea data-bind="list.${i}.text" aria-label="Categories for ${q.label}" placeholder="Type or paste, separated by commas">${esc(q.text)}</textarea></div>
        <label class="item"><span class="grow">Activated</span><input type="checkbox" class="sw" data-bind="list.${i}.activated" ${q.activated ? 'checked' : ''}></label>
        <div class="item"><label for="q${i}a">Starts</label><input id="q${i}a" type="date" data-bind="list.${i}.start" value="${esc(q.start)}"></div><div class="item"><label for="q${i}b">Ends</label><input id="q${i}b" type="date" data-bind="list.${i}.end" value="${esc(q.end)}"></div></div>
      <div data-read="${i}">${understood(q)}</div>${i ? '' : `<p class="hint num">${usd(Math.min(card.rotating.cap, E.capUsed(s, card, q)))} of the ${usd(card.rotating.cap)} cap used, from purchases logged on ${esc(card.short)}.</p>`}`).join('')}`,
    onInput: (k, d, sh) => { const m = k.match(/^list\.(\d)\.text$/); if (m) sh.el.querySelector(`[data-read="${m[1]}"]`).innerHTML = understood(d.list[+m[1]]); },
    save: (d, sh) => {
      if (d.list.some(q => !q.start || !q.end || q.end < q.start)) return sh.fail('Check the dates.');
      const keep = S().quarters.filter(q => !d.list.some(x => x.id === q.id));
      S().quarters = [...keep, ...d.list.filter(q => E.norm(q.text)).map(({ label, ...q }) => q)].sort((a, b) => a.start.localeCompare(b.start));
      sh.close(); app.commit(); toast('Saved');
    },
  });
};
const understood = q => { const list = E.readRotating(q.text, S()); return list.length ? `<p class="hint">Counts for: ${list.map(p => esc([...p.types.map(t => E.typeOf(t).name), ...(p.types.length ? [] : [`stores named “${p.label}”`])].join(', '))).join('; ')}</p>` : ''; };

/* ---------- budget categories ---------- */
actions.budgets = () => openSheet({
  title: 'Budget categories', tall: true,
  body: () => { const s = S(), gone = s.budgets.filter(b => b.archived), m = E.monthOf(E.today()); return `<div class="list">${s.budgets.filter(b => !b.archived).map(b => row('budget', `${b.emoji} ${b.name}`, E.limitIn(b, m) == null ? 'Track only' : usd(E.limitIn(b, m)), `data-id="${esc(b.id)}"`)).join('')}<button class="item" style="color:var(--blue)" data-act="budget">Add a category</button></div>
    ${gone.length ? `<div class="section"><h3>Removed</h3></div><div class="list">${gone.map(b => `<div class="item"><span class="grow">${esc(b.emoji)} ${esc(b.name)}</span><button class="link" data-act="restoreBudget" data-id="${esc(b.id)}">Restore</button></div>`).join('')}</div>` : ''}`; },
});
actions.restoreBudget = ({ id }) => { S().budgets.find(b => b.id === id).archived = false; app.commit(); };
actions.budget = ({ id }) => {
  const old = id && S().budgets.find(b => b.id === id);
  openSheet({
    title: old ? old.name : 'New category', draft: old ? { name: old.name, emoji: old.emoji, soft: !!old.soft } : { name: '', emoji: '🏷️', limit: '', soft: false },
    body: (d, sh) => `${err(sh)}<div class="list">${field('name', 'Name', d.name)}${field('emoji', 'Emoji', d.emoji, 'maxlength="8"')}${old ? '' : field('limit', 'Monthly limit', d.limit, 'inputmode="decimal" placeholder="Empty = track only"')}
      <label class="item"><span class="grow">Limit is only a guide<br><span class="small soft">Going over never turns the ring orange or red.</span></span><input type="checkbox" class="sw" data-bind="soft" ${d.soft ? 'checked' : ''}></label></div>
      ${old ? '<button class="btn quiet" style="margin-bottom:16px" data-act="editLimit" data-id="' + esc(id) + '">Edit limit</button><button class="btn danger card" data-act="dropBudget">Remove category</button><p class="hint">Past purchases keep this category. You can restore it later.</p>' : ''}`,
    acts: { dropBudget: (_, sh) => { old.archived = true; sh.close(); app.commit(); toast('Removed', 'Undo', () => { old.archived = false; app.commit(); }); } },
    save: (d, sh) => {
      if (!d.name.trim()) return sh.fail('Give the category a name.');
      const base = { name: d.name.trim(), emoji: d.emoji.trim() || '🏷️', soft: d.soft };
      if (old) Object.assign(old, base); else S().budgets.push({ id: E.uid(), ...base, limits: [{ from: '0000-00', amount: num(d.limit) }], overrides: {}, items: [], archived: false });
      sh.close(); app.commit(); toast('Saved');
    },
  });
};

actions.buckets = () => openSheet({
  title: 'Savings buckets', draft: { list: structuredClone(S().buckets) },
  body: d => `<div class="list">${d.list.map((b, i) => `<div class="item"><input style="text-align:left" data-bind="list.${i}.name" aria-label="Bucket name" placeholder="Name" value="${esc(b.name)}"><input style="flex:0 0 80px" inputmode="decimal" data-bind="list.${i}.deposit" aria-label="Monthly deposit" placeholder="$0" value="${esc(b.deposit ?? '')}"><span class="soft small">/month</span><button class="icon-btn over-text" style="margin-right:-12px" data-act="drop" data-n="${i}" aria-label="Remove ${esc(b.name)}">✕</button></div>`).join('')}<button class="item" style="color:var(--blue)" data-act="add">Add a bucket</button></div><p class="hint">Enter what you put into each one per month. Goals warns you when it isn't enough.</p>`,
  acts: { add: (_, sh) => { sh.draft.list.push({ id: E.uid(), name: '', deposit: null }); sh.refresh(); [...sh.el.querySelectorAll('[aria-label="Bucket name"]')].at(-1).focus(); }, drop: ({ n }, sh) => { sh.draft.list.splice(+n, 1); sh.refresh(); } },
  save: (d, sh) => { S().buckets = d.list.filter(b => b.name.trim()).map(b => ({ ...b, name: b.name.trim(), deposit: num(b.deposit) })); sh.close(); app.commit(); toast('Saved'); },
});

/* ---------- stores and keywords ---------- */
actions.rules = () => openSheet({
  title: 'Stores and keywords', tall: true, draft: { q: '' },
  body: d => `<input class="big-input" style="background:var(--card);margin-bottom:16px" type="search" data-bind="q" placeholder="Search" aria-label="Search stores" value="${esc(d.q)}"><div data-rules>${ruleList(d.q)}</div>`,
  onInput: (k, d, sh) => { sh.el.querySelector('[data-rules]').innerHTML = ruleList(d.q); },
});
const ruleList = q => {
  const t = E.norm(q), all = E.allRules(S()).filter(r => !t || [r.name, ...(r.also || [])].some(n => E.norm(n).includes(t))).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="list"><button class="item" style="color:var(--blue)" data-act="rule">Add a store or keyword</button>${all.map(r => row('rule', r.name, E.typeOf(r.cat).name, `data-name="${esc(r.name)}"`)).join('')}</div>`;
};
actions.rule = ({ name }) => {
  const old = name && E.allRules(S()).find(r => r.name === name);
  openSheet({
    title: old ? old.name : 'New store', draft: old ? { name: old.name, also: (old.also || []).join(', '), cat: old.cat, budget: old.budget || '' } : { name: '', also: '', cat: 'other', budget: '' },
    body: (d, sh) => `${err(sh)}<div class="list">${field('name', 'Name', d.name)}${field('also', 'Also called', d.also, 'placeholder="Separate with commas"')}
      <div class="item"><label for="r-cat">Store type, for points</label><select id="r-cat" data-bind="cat">${typeOptions(d.cat)}</select></div><div class="item"><label for="r-bud">Budget</label><select id="r-bud" data-bind="budget">${budgetOptions(d.budget).replace('Choose…', 'Usual for this type')}</select></div></div>
      ${old ? '<button class="btn danger card" data-act="dropRule">Delete</button>' : ''}`,
    acts: { dropRule: (_, sh) => { const s = S(); s.rules = s.rules.filter(r => r.name !== name); s.hiddenRules = [...new Set([...s.hiddenRules, E.norm(name)])]; sh.close(); app.commit(); toast('Deleted'); } },
    save: (d, sh) => {
      if (E.norm(d.name).length < 2) return sh.fail('Enter a name.');
      const s = S(), same = [E.norm(d.name), E.norm(name)];
      s.rules = s.rules.filter(r => !same.includes(E.norm(r.name)));
      if (old && E.norm(name) !== E.norm(d.name)) s.hiddenRules = [...new Set([...s.hiddenRules, E.norm(name)])];
      const { learned, ...rest } = old || {};
      s.rules.push({ ...rest, name: d.name.trim(), also: d.also.split(',').map(x => x.trim()).filter(Boolean), cat: d.cat, budget: d.budget || undefined });
      s.hiddenRules = s.hiddenRules.filter(h => h !== E.norm(d.name));
      sh.close(); app.commit(); toast('Saved');
    },
  });
};

/* ---------- exports, backup, import ---------- */
actions.exportMonth = () => {
  const now = E.monthOf(E.today()), months = [...new Set([now, E.addMonths(now, -1), ...S().purchases.map(p => E.monthOf(p.date))])].sort().reverse();
  openSheet({
    title: 'Monthly summary', tall: true, draft: { month: now },
    body: d => `<div class="list"><div class="item"><label for="m-pick">Month</label><select id="m-pick" data-bind="month" data-redraw>${months.map(m => option(m, monthName(m), d.month)).join('')}</select></div></div>
      <button class="btn" data-act="share" style="margin-bottom:16px">Share summary</button><p class="hint" style="margin-top:0">Shares two files: a spreadsheet (CSV) and the readable summary below.</p>
      <pre class="card tiny" style="white-space:pre-wrap;font-family:inherit;margin-top:0">${esc(monthlySummary(S(), d.month).text)}</pre>`,
    acts: { share: async (_, sh) => { const m = sh.draft.month, x = monthlySummary(S(), m); await shareFiles([{ name: `spending-${m}.csv`, text: x.csv, type: 'text/csv' }, { name: `spending-${m}.txt`, text: x.text, type: 'text/plain' }], `Spending ${monthName(m)}`); } },
  });
};
actions.exportBusiness = () => {
  const y = +E.today().slice(0, 4), years = [...new Set([y, y - 1, ...S().purchases.map(p => +p.date.slice(0, 4))])].sort((a, b) => b - a);
  openSheet({
    title: 'Business purchases', draft: { year: y },
    body: d => { const x = businessCsv(S(), d.year); return `<div class="list"><div class="item"><label for="y-pick">Year</label><select id="y-pick" data-bind="year" data-redraw>${years.map(n => option(n, n, d.year)).join('')}</select></div></div><p class="card">${x.count ? `${x.count} purchase${x.count > 1 ? 's' : ''}, <strong class="num">${usd(x.total)}</strong>` : 'No purchases are marked Business for this year.'}</p><button class="btn" data-act="share" ${x.count ? '' : 'disabled'}>Share file</button>`; },
    acts: { share: (_, sh) => shareFiles([{ name: `business-${sh.draft.year}.csv`, text: businessCsv(S(), sh.draft.year).csv, type: 'text/csv' }], `Business ${sh.draft.year}`) },
  });
};
async function saveBackup(suffix = '') {
  const ok = await shareFiles([{ name: `spending-points-backup-${E.today()}${suffix}.json`, text: backupJson(S()), type: 'application/json' }], 'Spending & Points backup');
  if (ok) { S().lastBackup = E.today(); app.commit(); }
  return ok;
}
actions.backup = () => saveBackup();

// The backup goes first, and nothing is deleted if it's canceled.
actions.clearPurchases = () => {
  const dates = S().purchases.map(p => p.date).sort(), count = n => `${n} purchase${n === 1 ? '' : 's'}`;
  const day = d => E.toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const found = d => {
    const n = E.inRange(S(), d.from, d.to).length;
    const text = !d.from || !d.to ? 'Choose both dates.' : d.to < d.from ? 'The end date is before the start date.' : n ? `${count(n)} from ${day(d.from)} to ${day(d.to)}, including refunds and reimbursed ones.` : 'No purchases in those dates.';
    return `<p class="card">${text}</p><button class="btn danger card" data-act="clear" ${n ? '' : 'disabled'}>Back up, then delete${n ? ` ${n}` : ''}</button>`;
  };
  openSheet({
    title: 'Clear purchases', draft: { from: '', to: '' },
    body: (d, sh) => `${err(sh)}<p class="hint" style="margin-top:0">${dates.length ? `You have ${count(dates.length)}, from ${day(dates[0])} to ${day(dates.at(-1))}. ` : ''}Both dates are included. Budgets, cards and goals stay.</p>
      <div class="list">${field('from', 'From', d.from, 'type="date"')}${field('to', 'To', d.to, 'type="date"')}</div><div data-found aria-live="polite">${found(d)}</div>`,
    onInput: (k, d, sh) => { sh.el.querySelector('[data-found]').innerHTML = found(d); },
    acts: {
      clear: async (_, sh) => {
        const { from, to } = sh.draft, n = E.inRange(S(), from, to).length;
        sh.error = '';
        if (!await saveBackup('-before-clearing')) return sh.fail("The backup wasn't saved, so nothing was deleted.");
        if (!await confirmSheet(`Delete ${count(n)}?`, `Everything from ${day(from)} to ${day(to)} will be deleted. Check that the backup was saved first. It can bring everything back.`, `Delete ${count(n)}`, true)) return;
        const gone = E.clearRange(S(), from, to);
        sh.close(); app.commit();
        toast(`Deleted ${count(gone.length)}`, 'Undo', () => { S().purchases.push(...gone); app.commit(); });
      },
    },
  });
};
actions.importFile = () => importSheet({
  title: 'Import settings or a backup',
  hint: 'Pick my-settings.json or a backup you saved.',
  placeholder: 'Open the file, select all, copy, then paste here.',
  read: readTextFile, use: loadAppFile,
});
async function loadAppFile(text, sheet) {
  const file = readAppFile(text), n = S().purchases.length;
  if (file.kind === 'backup') {
    const inside = file.state.purchases.length;
    if (!await confirmSheet('Restore this backup?', `It has ${inside} purchases, saved ${String(file.saved || '').slice(0, 10)}. It replaces everything in the app now (${n} purchases).`, 'Restore backup')) return;
    app.state = file.state;
  } else {
    const used = n || S().limitChanges.length || S().rules.length;
    if (used && !await confirmSheet('Load these settings?', 'Your cards, limits and store list will be replaced. Your purchases and goals stay.', 'Load settings')) return;
    applySettings(S(), file.data);
  }
  sheet.close(); await app.commit(); toast(file.kind === 'backup' ? 'Backup restored' : 'Settings loaded');
}
