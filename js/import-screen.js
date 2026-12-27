import * as E from './engine.js';
import { readTextFile, readBankCsv, matchCard, guessCard, planImport, toAdd, applyImport } from './importer.js';
import { app, actions } from './core.js';
import { esc, usd, openSheet, toast, importSheet } from './ui.js';
import { plastic } from './app.js';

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
  const start = { card: guessCard(file, S().cards), guessed: true, useOne: false, flip: file.flip };
  // Re-sorting after a card change keeps the switches already turned on or off.
  const plan = (d, keep = true) => {
    const old = keep && d.plan;
    d.plan = planImport(file, d.card, S(), d.flip, d.useOne);
    if (old) for (const k of ['duplicates', 'skipped']) d.plan[k].forEach((x, i) => { x.take = old[k][i].take; });
  };
  const noCard = () => file.lines.filter(l => !matchCard(l.cardText, S().cards));
  const cardName = r => (r.card ? esc(E.cardOf(S(), r.card)?.short) : '<span class="over-text">No card yet</span>');
  plan(start);
  openSheet({
    title: 'Import purchases', saveLabel: 'Import', tall: true, draft: start,
    body: (d, sh) => {
      const p = d.plan, adding = toAdd(p), loose = p.ready.filter(r => !r.budget).length;
      const blank = noCard(), unknown = [...new Set(blank.map(l => l.cardText).filter(t => E.norm(t)))];
      const picking = d.useOne || blank.length > 0;
      const heading = d.useOne ? 'Card for every purchase' : file.hasCards ? `Card for the ${blank.length} line${blank.length === 1 ? '' : 's'} without one` : 'Which card is this file for?';
      return `<p class="hint" style="margin-top:0">${{ chase: 'Chase file', bank: 'Bank or credit union file' }[file.guess] || 'Purchase list'} · ${file.lines.length} lines${file.unreadable ? ` · ${file.unreadable} couldn't be read` : ''}</p>
        ${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
        ${file.hasCards ? `<div class="list"><label class="item"><span class="grow">Use one card for everything<br><span class="small soft">Off: each purchase keeps the card in the file's Card column.</span></span><input type="checkbox" class="sw" data-bind="useOne" data-redraw ${d.useOne ? 'checked' : ''}></label></div>` : ''}
        ${picking ? `<div class="section" style="margin-top:0"><h3>${heading}</h3></div>
        ${unknown.length && !d.useOne ? `<p class="hint" style="margin-top:0">Not sure which card this is: ${unknown.slice(0, 4).map(t => `“${esc(t)}”`).join(', ')}.</p>` : ''}
        ${d.card && d.guessed ? '<p class="hint" style="margin-top:0">This card is a guess from the file. Change it if it\'s wrong.</p>' : ''}
        <div class="list">${S().cards.map(c => `<label class="item">${plastic(c, true)}<span class="grow">${esc(c.name)}</span><input type="radio" name="card" value="${esc(c.id)}" data-bind="card" data-redraw ${c.id === d.card ? 'checked' : ''} style="flex:none;width:22px;height:22px"></label>`).join('')}<button class="item" style="color:var(--blue)" data-act="addCard">+ Add card</button></div>` : ''}
        <div class="card"><p class="pick-name">${adding.length} to add · ${usd(E.sum(adding.map(r => r.amount)))}</p>${loose ? `<p class="small soft">${loose} will need a category.</p>` : ''}${p.already.length ? `<p class="small soft">${p.already.length} already imported before.</p>` : ''}</div>
        ${p.duplicates.length ? `<div class="section"><h3>Already logged?</h3></div><p class="hint" style="margin-top:0">Turn on only the ones that are really separate purchases.</p><div class="list">${p.duplicates.map((x, i) => `<label class="item"><span class="grow">${esc(x.row.merchant)} <span class="num">$${x.row.amount.toFixed(2)}</span><br><span class="small soft">Bank: ${short(x.row.date)} · ${cardName(x.row)}. You logged ${esc(x.existing.merchant || x.existing.note || 'a purchase')} on ${short(x.existing.date)}.</span></span><span class="small soft">Add</span><input type="checkbox" class="sw" data-bind="plan.duplicates.${i}.take" data-redraw ${x.take ? 'checked' : ''}></label>`).join('')}</div>` : ''}
        ${p.ready.length ? `<div class="section"><h3>New purchases</h3></div><div class="list">${p.ready.map(r => { const b = S().budgets.find(x => x.id === r.budget); return `<div class="item"><span style="font-size:20px" aria-hidden="true">${b ? esc(b.emoji) : '🏷️'}</span><span class="grow">${esc(r.merchant)}<br><span class="small soft">${short(r.date)} · ${cardName(r)}</span></span><span class="num">$${r.amount.toFixed(2)}</span></div>`; }).join('')}</div>` : ''}
        ${p.skipped.length ? `<div class="section"><h3>Skipped</h3></div><p class="hint" style="margin-top:0">These don't look like purchases. Turn on any that are.</p><div class="list">${p.skipped.map((x, i) => `<label class="item"><span class="grow">${esc(x.row.merchant)}<br><span class="small soft">${short(x.row.date)} · ${cardName(x.row)} · ${esc(x.reason)}</span></span><span class="num">$${x.row.amount.toFixed(2)}</span><input type="checkbox" class="sw" data-bind="plan.skipped.${i}.take" data-redraw ${x.take ? 'checked' : ''}></label>`).join('')}</div>` : ''}
        ${file.bank === 'chase' ? '' : `<div class="list"><label class="item"><span class="grow">Purchases and deposits are swapped<br><span class="small soft">Turn this on or off if deposits show up as purchases.</span></span><input type="checkbox" class="sw" data-bind="flip" data-redraw ${d.flip ? 'checked' : ''}></label></div>`}`;
    },
    onInput: (k, d, sh) => {
      if (k === 'card') d.guessed = false;
      if (k === 'card' || k === 'flip' || k === 'useOne') { sh.error = ''; plan(d, k !== 'flip'); }
    },
    acts: {
      addCard: (_, sh) => actions.card({ csv: file.bank, onAdded: id => { Object.assign(sh.draft, { card: id, guessed: false }); sh.error = ''; plan(sh.draft); sh.refresh(); } }),
    },
    save: (d, sh) => {
      const left = toAdd(d.plan).filter(r => !r.card).length;
      if (left) return sh.fail(file.hasCards && !d.useOne ? `Choose a card for the ${left} purchase${left > 1 ? 's' : ''} without one.` : 'Choose which card this file is for.');
      const added = applyImport(d.plan, S()), ids = new Set(added.map(p => p.id));
      sh.close(); app.commit();
      const undo = () => { S().purchases = S().purchases.filter(p => !ids.has(p.id)); app.commit(); };
      toast(added.length ? `Added ${added.length} purchase${added.length > 1 ? 's' : ''}` : 'Nothing new to add', added.length ? 'Undo' : null, undo);
      if (added.some(p => !p.budget)) actions.needs({});
    },
  });
}
