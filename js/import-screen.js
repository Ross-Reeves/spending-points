import * as E from './engine.js';
import { readTextFile, readBankCsv, matchCard, guessCard, planImport, toAdd, undecided, categoryQuestions, ADD_NEW, LATER, replaced, applyImport, undoImport } from './importer.js';
import { app, actions } from './core.js';
import { esc, usd, openSheet, toast, importSheet } from './ui.js';
import { money } from './exporter.js';
import { plastic, budgetOptions } from './app.js';

const S = () => app.state;
const short = d => E.toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

actions.importBank = () => importSheet({
  title: 'Import from a bank',
  hint: 'Pick the CSV file you downloaded from your bank.',
  placeholder: 'Open the CSV, select all, copy, then paste here. Include the top row with the column names.',
  read: readTextFile,
  use: (text, sh) => {
    const file = readBankCsv(text);
    if (!file) throw new Error("No purchases found. It needs a top row with column names, including a date, a description and an amount.");
    if (!file.lines.length) throw new Error('The columns look right, but there are no purchases under them.');
    sh.close(); preview(file);
  },
});
function preview(file) {
  const start = { card: guessCard(file, S().cards), guessed: true, useOne: false, flip: file.flip, picks: new Map() };
  // Re-sorting after a change keeps the choices already made about the same lines.
  const plan = d => {
    const old = d.plan;
    d.plan = planImport(file, d.card, S(), d.flip, d.useOne, d.picks);
    if (!old) return;
    for (const x of d.plan.duplicates) x.choice = old.duplicates.find(o => o.n === x.n && o.existing.id === x.existing.id)?.choice || null;
    for (const x of d.plan.skipped) x.take = !!old.skipped.find(o => o.n === x.n && o.reason === x.reason)?.take;
  };
  const waiting = (d, row) => d.plan.unknown.some(u => !u.pick && u.rows.includes(row));
  const budgetName = (d, id) => { const b = S().budgets.find(x => x.id === id) || d.plan.newBudgets.find(x => x.id === id); return b ? b.name : 'Needs category'; };
  // What is saved now, next to what Replace would leave. Differences are bold.
  const compare = (d, x, i) => {
    const now = x.existing, next = replaced(now, x.row, x.given, S()), yes = v => (v ? 'Yes' : 'No');
    const line = (label, a, b, kept) => `<tr><th scope="row">${label}</th><td>${esc(a)}</td><td>${a === b ? esc(b) : `<strong>${esc(b)}</strong>`}${kept ? '<br><span class="tiny soft">Not in file, kept</span>' : ''}</td></tr>`;
    const choice = (id, label) => `<button class="chip" data-act="choose" data-i="${i}" data-choice="${id}" aria-pressed="${x.choice === id}">${label}</button>`;
    return `<div class="card dupe" role="group" aria-label="${esc(now.merchant || 'Purchase')} ${money(Math.abs(now.amount))}" data-dupe="${i}"><p><strong class="num">${money(Math.abs(x.row.amount))}</strong> <span class="soft">${x.row.amount < 0 ? 'refund ' : ''}on ${cardName(x.row)}</span></p>
      <table><thead><tr><td></td><th scope="col">Existing</th><th scope="col">File</th></tr></thead><tbody>
        ${line('Date', short(now.date), short(next.date))}
        ${line('Merchant', now.merchant || now.note || 'None', next.merchant || next.note || 'None')}
        ${line('Category', budgetName(d, now.budget), waiting(d, x.row) ? 'Choose below' : budgetName(d, next.budget), !waiting(d, x.row) && !x.given.category && next.budget === now.budget)}
        ${line('Reimbursed', yes(now.reimbursed), yes(next.reimbursed), !x.given.reimbursed)}
        ${line('Business', yes(now.business), yes(next.business), !x.given.business)}
        ${line('Note', now.note || 'None', next.note || 'None', !x.given.note)}
      </tbody></table>
      <div class="choices">${choice('skip', 'Skip')}${choice('replace', 'Replace')}${choice('add', 'Add anyway')}</div></div>`;
  };
  const noCard = () => file.lines.filter(l => !matchCard(l.cardText, S().cards));
  const cardName = r => (r.card ? esc(E.cardOf(S(), r.card)?.short) : '<span class="over-text">No card yet</span>');
  plan(start);
  openSheet({
    title: 'Import purchases', saveLabel: 'Import', tall: true, draft: start,
    body: (d, sh) => {
      const p = d.plan, adding = toAdd(p), asks = categoryQuestions(p), unanswered = asks.filter(u => !u.pick).length, loose = adding.filter(r => !r.budget && !waiting(d, r)).length, open = undecided(p), replacing = p.duplicates.filter(x => x.choice === 'replace').length, buys = adding.filter(r => r.amount > 0), refunds = adding.filter(r => r.amount < 0), total = E.sum(buys.map(r => r.amount)), fresh = p.ready.filter(r => r.amount > 0);
      const blank = noCard(), unknown = [...new Set(blank.map(l => l.cardText).filter(t => E.norm(t)))];
      const picking = d.useOne || blank.length > 0;
      const heading = d.useOne ? 'Card for every purchase' : file.hasCards ? `Card for the ${blank.length} line${blank.length === 1 ? '' : 's'} without one` : 'Which card is this file for?';
      return `<p class="hint" style="margin-top:0">${{ chase: 'Chase file', bank: 'Bank or credit union file' }[file.guess] || 'Purchase list'} · ${file.lines.length} lines${file.unreadable ? ` · ${file.unreadable} couldn't be read` : ''}</p>
        ${sh.error && !d.errorAt ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
        ${file.hasCards ? `<div class="list"><label class="item"><span class="grow">Use one card for everything<br><span class="small soft">Off: each purchase keeps the card in the file's Card column.</span></span><input type="checkbox" class="sw" data-bind="useOne" data-redraw ${d.useOne ? 'checked' : ''}></label></div>` : ''}
        ${picking ? `<div class="section" style="margin-top:0"><h3>${heading}</h3></div>
        ${unknown.length && !d.useOne ? `<p class="hint" style="margin-top:0">Not sure which card this is: ${unknown.slice(0, 4).map(t => `“${esc(t)}”`).join(', ')}.</p>` : ''}
        ${d.card && d.guessed ? '<p class="hint" style="margin-top:0">This card is a guess from the file. Change it if it\'s wrong.</p>' : ''}
        <div class="list">${S().cards.map(c => `<label class="item">${plastic(c, true)}<span class="grow">${esc(c.name)}</span><input type="radio" name="card" value="${esc(c.id)}" data-bind="card" data-redraw ${c.id === d.card ? 'checked' : ''} style="flex:none;width:22px;height:22px"></label>`).join('')}<button class="item" style="color:var(--blue)" data-act="addCard">+ Add card</button></div>` : ''}
        <div class="card"><p class="pick-name">${buys.length} to add · ${usd(total)}</p>${refunds.length ? `<p class="small soft">Plus ${refunds.length} refund${refunds.length > 1 ? 's' : ''} (${usd(Math.abs(E.sum(refunds.map(r => r.amount))))}), hidden from your Log.</p>` : ''}${replacing ? `<p class="small soft">${replacing} to replace.</p>` : ''}${open ? `<p class="small near-text">${open} possible duplicate${open > 1 ? 's' : ''} to decide.</p>` : ''}${unanswered ? `<p class="small near-text">${unanswered} categor${unanswered > 1 ? 'ies' : 'y'} to choose.</p>` : ''}${loose ? `<p class="small soft">${loose} without a category. You'll be asked about ${loose === 1 ? 'it' : 'each one'} after importing.</p>` : ''}</div>
        ${p.duplicates.length ? `<div class="section"><h3>Possible duplicates</h3><span class="small soft">${p.duplicates.length}</span></div>
        <p class="hint" style="margin-top:0">Same card and amount, within 3 days. Skip leaves yours alone, Replace overwrites it with the file's version, and Add anyway keeps both.</p>
        ${sh.error && d.errorAt === 'dupes' ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
        ${p.duplicates.length > 1 ? `<div class="card"><p class="small soft" style="margin-bottom:8px">Apply to all ${p.duplicates.length}</p><div class="row-btns">${[['skip', 'Skip all'], ['replace', 'Replace all']].map(([id, label]) => `<button class="chip" style="text-align:center" data-act="chooseAll" data-choice="${id}" aria-pressed="${p.duplicates.every(x => x.choice === id)}">${label}</button>`).join('')}</div></div>` : ''}
        ${p.duplicates.map((x, i) => compare(d, x, i)).join('')}` : ''}
        ${asks.length ? `<div class="section"><h3>Which category?</h3><span class="small soft">${asks.length}</span></div>
        <p class="hint" style="margin-top:0">The file uses these names, but none of your categories is called that.</p>
        ${sh.error && d.errorAt === 'categories' ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
        <div class="list">${asks.map(u => `<div class="item"><label class="grow" for="cat-${u.i}">${esc(u.name)}<br><span class="small soft">${u.count} line${u.count > 1 ? 's' : ''}</span></label><select id="cat-${u.i}" style="max-width:58%" data-bind="plan.unknown.${u.i}.pick" data-redraw>${budgetOptions(u.pick)}${[[ADD_NEW, `Add “${u.name}” as new`], [LATER, 'Decide after import']].map(([v, label]) => `<option value="${v}" ${v === u.pick ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div>`).join('')}</div>` : ''}
        ${fresh.length ? `<div class="section"><h3>New purchases</h3></div><div class="list">${fresh.map(r => { const b = S().budgets.find(x => x.id === r.budget); return `<div class="item"><span style="font-size:20px" aria-hidden="true">${b ? esc(b.emoji) : '🏷️'}</span><span class="grow">${esc(r.merchant)}<br><span class="small soft">${short(r.date)} · ${cardName(r)} · ${waiting(d, r) ? 'Choose category above' : esc(budgetName(d, r.budget))}</span>${r.reimbursed ? ' <span class="tag">Reimbursed</span>' : ''}${r.business ? ' <span class="tag">Business</span>' : ''}</span><span class="num">${money(r.amount)}</span></div>`; }).join('')}</div>` : ''}
        ${p.skipped.length ? `<div class="section"><h3>Skipped</h3></div><p class="hint" style="margin-top:0">These don't look like purchases or refunds. Turn on any to add them. Money back is added as a refund.</p><div class="list">${p.skipped.map((x, i) => `<label class="item"><span class="grow">${esc(x.row.merchant)}<br><span class="small soft">${short(x.row.date)} · ${cardName(x.row)} · ${esc(x.reason)}${x.row.amount < 0 ? ', money back' : ''}</span></span><span class="num">${money(Math.abs(x.row.amount))}</span><input type="checkbox" class="sw" data-bind="plan.skipped.${i}.take" data-redraw ${x.take ? 'checked' : ''}></label>`).join('')}</div>` : ''}
        ${file.bank === 'chase' && !file.flip ? '' : `<div class="list"><label class="item"><span class="grow">Negative amounts are refunds<br><span class="small soft">Turn off if your file writes purchases as negatives.</span></span><input type="checkbox" class="sw" data-bind="flip" data-redraw ${d.flip ? 'checked' : ''}></label></div>`}`;
    },
    onInput: (k, d, sh) => {
      if (k === 'card') d.guessed = false;
      if (k.startsWith('plan.unknown.')) { const u = d.plan.unknown[+k.split('.')[2]]; d.picks.set(u.key, u.pick); sh.error = ''; plan(d); }
      if (['card', 'flip', 'useOne'].includes(k)) { sh.error = ''; plan(d); }
    },
    acts: {
      choose: ({ i, choice }, sh) => { sh.draft.plan.duplicates[i].choice = choice; sh.error = ''; sh.refresh(); sh.el.querySelector(`[data-dupe="${i}"] [data-choice="${choice}"]`)?.focus({ preventScroll: true }); },
      chooseAll: ({ choice }, sh) => { for (const x of sh.draft.plan.duplicates) x.choice = choice; sh.error = ''; sh.refresh(); sh.el.querySelector(`[data-act="chooseAll"][data-choice="${choice}"]`)?.focus({ preventScroll: true }); },
      addCard: (_, sh) => actions.card({ csv: file.bank, onAdded: id => { Object.assign(sh.draft, { card: id, guessed: false }); sh.error = ''; plan(sh.draft); sh.refresh(); } }),
    },
    save: (d, sh) => {
      d.errorAt = '';
      const left = toAdd(d.plan).filter(r => !r.card).length;
      if (left) return sh.fail(file.hasCards && !d.useOne ? `Choose a card for the ${left} purchase${left > 1 ? 's' : ''} without one.` : 'Choose which card this file is for.');
      const open = undecided(d.plan);
      if (open) { d.errorAt = 'dupes'; return sh.fail(`Choose Skip, Replace or Add anyway for ${open === 1 ? 'the last one' : `the ${open} that are left`}.`); }
      const asks = categoryQuestions(d.plan).filter(u => !u.pick).length;
      if (asks) { d.errorAt = 'categories'; return sh.fail(`Choose a category for ${asks === 1 ? 'the last name' : `the ${asks} names that are left`}.`); }
      const done = applyImport(d.plan, S()), { added, changed } = done;
      sh.close(); app.commit();
      const parts = [added.length && `added ${added.length}`, changed.length && `replaced ${changed.length}`].filter(Boolean).join(', ');
      toast(parts ? parts[0].toUpperCase() + parts.slice(1) : 'Nothing to add', parts ? 'Undo' : null, () => { undoImport(done, S()); app.commit(); });
      if ([...added, ...changed].some(p => !p.budget)) actions.needs({});
    },
  });
}
