import * as E from './engine.js';
import { readTextFile, readBankCsv, planImport, applyImport } from './importer.js';
import { app, actions } from './core.js';
import { esc, usd, openSheet, toast, importSheet } from './ui.js';
import { plastic } from './app.js';

const S = () => app.state;
const short = d => E.toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const line = r => `<span class="grow">${esc(r.merchant)}<br><span class="small soft">${short(r.date)}</span></span><span class="num">$${r.amount.toFixed(2)}</span>`;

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
  // Only cards that fit this bank. With just one, it's chosen for you.
  const fits = S().cards.filter(c => (file.bank === 'chase' ? c.csv === 'chase' : c.csv !== 'chase'));
  const cards = fits.length ? fits : S().cards;
  const start = { card: cards.length === 1 ? cards[0].id : '', flip: file.flip };
  const plan = d => { d.plan = d.card ? planImport(file, d.card, S(), d.flip) : null; };
  plan(start);
  openSheet({
    title: 'Import purchases', saveLabel: 'Import', tall: true, draft: start,
    body: (d, sh) => {
      const p = d.plan, adding = p ? p.ready.length + p.duplicates.filter(x => x.take).length + p.skipped.filter(x => x.take).length : 0;
      const loose = p ? p.ready.filter(r => !r.budget).length : 0;
      return `<p class="hint" style="margin-top:0">${file.bank === 'chase' ? 'Chase file' : 'Bank or credit union file'} · ${file.lines.length} lines${file.unreadable ? ` · ${file.unreadable} couldn't be read` : ''}</p>
        ${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
        <div class="section" style="margin-top:0"><h3>Which card is this file for?</h3></div>
        <div class="list">${cards.map(c => `<label class="item">${plastic(c, true)}<span class="grow">${esc(c.name)}</span><input type="radio" name="card" value="${esc(c.id)}" data-bind="card" data-redraw ${c.id === d.card ? 'checked' : ''} style="flex:none;width:22px;height:22px"></label>`).join('')}</div>
        ${!p ? '' : `
        <div class="card"><p class="pick-name">${adding} to add · ${usd(E.sum([...p.ready, ...p.duplicates.filter(x => x.take).map(x => x.row), ...p.skipped.filter(x => x.take).map(x => x.row)].map(r => r.amount)))}</p>${loose ? `<p class="small soft">${loose} will need a category.</p>` : ''}${p.already.length ? `<p class="small soft">${p.already.length} already imported before.</p>` : ''}</div>
        ${p.duplicates.length ? `<div class="section"><h3>Already logged?</h3></div><p class="hint" style="margin-top:0">Turn on only the ones that are really separate purchases.</p><div class="list">${p.duplicates.map((x, i) => `<label class="item"><span class="grow">${esc(x.row.merchant)} <span class="num">$${x.row.amount.toFixed(2)}</span><br><span class="small soft">Bank: ${short(x.row.date)}. You logged ${esc(x.existing.merchant || x.existing.note || 'a purchase')} on ${short(x.existing.date)}.</span></span><span class="small soft">Add</span><input type="checkbox" class="sw" data-bind="plan.duplicates.${i}.take" data-redraw ${x.take ? 'checked' : ''}></label>`).join('')}</div>` : ''}
        ${p.ready.length ? `<div class="section"><h3>New purchases</h3></div><div class="list">${p.ready.map(r => { const b = S().budgets.find(x => x.id === r.budget); return `<div class="item"><span style="font-size:20px" aria-hidden="true">${b ? esc(b.emoji) : '🏷️'}</span>${line(r)}</div>`; }).join('')}</div>` : ''}
        ${p.skipped.length ? `<div class="section"><h3>Skipped</h3></div><p class="hint" style="margin-top:0">These don't look like purchases. Turn on any that are.</p><div class="list">${p.skipped.map((x, i) => `<label class="item"><span class="grow">${esc(x.row.merchant)}<br><span class="small soft">${short(x.row.date)} · ${esc(x.reason)}</span></span><span class="num">$${x.row.amount.toFixed(2)}</span><input type="checkbox" class="sw" data-bind="plan.skipped.${i}.take" data-redraw ${x.take ? 'checked' : ''}></label>`).join('')}</div>` : ''}
        ${file.bank === 'chase' ? '' : `<div class="list"><label class="item"><span class="grow">Purchases and deposits are swapped<br><span class="small soft">Turn this on or off if deposits show up as purchases.</span></span><input type="checkbox" class="sw" data-bind="flip" data-redraw ${d.flip ? 'checked' : ''}></label></div>`}`}`;
    },
    onInput: (k, d, sh) => { if (k === 'card' || k === 'flip') { sh.error = ''; plan(d); } },
    save: (d, sh) => {
      if (!d.plan) return sh.fail('Choose which card this file is for.');
      const added = applyImport(d.plan, S()), ids = new Set(added.map(p => p.id));
      sh.close(); app.commit();
      const undo = () => { S().purchases = S().purchases.filter(p => !ids.has(p.id)); app.commit(); };
      toast(added.length ? `Added ${added.length} purchase${added.length > 1 ? 's' : ''}` : 'Nothing new to add', added.length ? 'Undo' : null, undo);
      if (added.some(p => !p.budget)) actions.needs({});
    },
  });
}
