import * as E from './engine.js';
import { BOOST } from './data.js';
import { app, actions } from './core.js';
import { esc, num, usd, icons, ring, openSheet, toast, pickFile, shrinkPhoto, confirmSheet } from './ui.js';
import { answerHtml, typeOptions } from './app.js';

const S = () => app.state;
const niceDate = d => E.toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const BADGES = { on: ['ok', 'On track'], behind: ['warn', 'Behind'], late: ['bad', 'Date passed'], ready: ['ok', 'Fully saved'], done: ['ok', 'Done'] };
const badge = b => (b ? `<span class="tag ${BADGES[b][0]}">${BADGES[b][1]}</span>` : '');
const face = g => (g.photo ? `<img src="${esc(g.photo)}" alt="">` : esc(g.emoji || '🎯'));
const need = st => (st.badge === 'late' ? `${usd(st.left)} still to go` : st.monthly != null ? `${usd(st.monthly)}/month · ${usd(st.weekly)}/week` : st.left ? 'No date set' : '');

export function goalsView() {
  const s = S(), open = s.goals.filter(g => !g.done), done = s.goals.filter(g => g.done), o = E.goalsOverview(s);
  const top = `<div class="top"><h1>Goals</h1><button class="icon-btn" data-act="goalEdit" aria-label="New goal">${icons.plus}</button></div>`;
  if (!s.goals.length) return `${top}<div class="empty"><h2>No goals yet</h2><p style="margin-bottom:20px">Save for a trip, a laptop or anything else.</p><button class="btn" data-act="goalEdit">Add a goal</button></div>`;
  return `${top}${open.length ? `<section class="card stack"><div><p class="pick-name num">${usd(o.total)} a month</p><p class="soft small">to set aside for ${open.length === 1 ? 'your goal' : 'all your goals'}${o.undated ? `. ${o.undated} without a date ${o.undated === 1 ? "isn't" : "aren't"} counted` : ''}</p></div>
      ${o.rows.filter(r => r.count).map(r => `<div><p>${esc(r.bucket?.name || 'No bucket')} needs <strong class="num">${usd(r.monthly)}/mo</strong> for ${r.count} goal${r.count > 1 ? 's' : ''}</p>${r.short ? `<p class="small near-text">⚠️ You put in ${usd(r.bucket.deposit)} a month, so it's ${usd(r.short)} short.</p>` : ''}</div>`).join('')}</section>` : ''}
    <div id="goal-list">${open.map(g => { const st = E.goalStatus(g); return `<div class="goal" data-goal="${esc(g.id)}"><button data-act="goal" data-id="${esc(g.id)}">${ring({ level: 'saving', fill: st.fill }, face(g), 'sm')}<span style="min-width:0"><strong>${esc(g.name)}</strong> ${badge(st.badge)}<br><span class="num small">${usd(st.saved)} of ${usd(g.target)}</span><br><span class="small soft num">${need(st)}</span></span></button><button class="handle" aria-label="Move ${esc(g.name)}. Use the arrow keys.">${icons.grip}</button></div>`; }).join('')}</div>
    ${done.length ? `<div class="section"><h2>Done</h2></div><div class="list">${done.map(g => `<button class="item" data-act="goal" data-id="${esc(g.id)}"><span style="font-size:24px">${esc(g.emoji || '🎯')}</span><span class="grow">${esc(g.name)}<br><span class="small soft">Reached ${niceDate(g.done)}</span></span><span class="end num">${usd(g.target)}</span></button>`).join('')}</div>` : ''}`;
}

actions.goal = ({ id }) => openSheet({
  title: S().goals.find(g => g.id === id).name, tall: true,
  body: () => {
    const s = S(), g = s.goals.find(x => x.id === id); if (!g) return '';
    const st = E.goalStatus(g), bucket = s.buckets.find(b => b.id === g.bucket), p = g.points, worth = E.travelWorth(g, s);
    return `<div style="text-align:center;margin-bottom:16px">${ring({ level: 'saving', fill: st.fill }, face(g), 'lg')}<p class="pick-name num">${usd(st.saved)} of ${usd(g.target)}</p><p class="soft num">${need(st)}</p><p style="margin-top:6px">${badge(st.badge)}</p></div>
      ${g.done ? '' : `<div class="row-btns" style="margin-bottom:16px"><button class="btn" data-act="goalAdd" data-id="${esc(id)}">Add money</button>${st.left ? '' : `<button class="btn quiet" data-act="goalDone" data-id="${esc(id)}">Mark done</button>`}</div>`}
      <div class="list"><div class="item"><span class="grow">Target date</span><span class="soft">${g.date ? niceDate(g.date) : 'Not set yet'}</span></div><div class="item"><span class="grow">Bucket</span><span class="soft">${esc(bucket?.name || 'None')}</span></div>
        ${g.link ? `<a class="item" href="${esc(g.link)}" target="_blank" rel="noopener noreferrer">View product</a>` : ''}
        ${p?.need ? `<div class="item"><span class="grow">${esc(p.label || 'Points')}<br><span class="small soft num">${(p.have || 0).toLocaleString()} of ${p.need.toLocaleString()} points${p.have >= p.need ? '' : `, ${(p.need - (p.have || 0)).toLocaleString()} to go`}</span>${worth ? `<br><span class="small num">${esc(worth)}</span><br><span class="tiny soft">${esc(BOOST.text)}</span>` : ''}</span>${p.have >= p.need ? '<span class="tag ok">Enough</span>' : ''}</div>` : ''}</div>
      ${st.close && !g.done ? `<div class="section"><h3>Best card to buy this with</h3></div><div class="card">${answerHtml(E.goalBuy(g, s))}<p class="tip" style="margin-top:12px">💡 Check the price history and wait for a sale if you're not in a hurry.</p></div>` : ''}
      ${g.adds.length ? `<div class="section"><h3>Money added</h3></div><div class="list">${[...g.adds].sort((a, b) => b.date.localeCompare(a.date)).map(a => `<div class="item"><span class="grow">${niceDate(a.date)}</span><span class="num">${a.amount < 0 ? '−' : ''}${usd(a.amount)}</span><button class="icon-btn" style="margin-right:-12px" data-act="goalUndo" data-id="${esc(id)}" data-add="${esc(a.id)}" aria-label="Remove">✕</button></div>`).join('')}</div>` : ''}
      <button class="btn quiet" data-act="goalEdit" data-id="${esc(id)}">Edit goal</button>`;
  },
});

actions.goalAdd = ({ id }) => openSheet({
  title: 'Add money', draft: { amount: '', date: E.today(), out: false },
  body: (d, sh) => `<div class="amount"><span>$</span><input data-focus inputmode="decimal" data-bind="amount" aria-label="Amount" placeholder="0" value="${esc(d.amount)}"></div>${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
    <div class="list"><div class="item"><label for="a-date">Date</label><input id="a-date" type="date" data-bind="date" value="${esc(d.date)}"></div><label class="item"><span class="grow">I took money out</span><input type="checkbox" class="sw" data-bind="out" ${d.out ? 'checked' : ''}></label></div>
    <p class="hint">This only updates your progress. It doesn't move real money.</p>`,
  save: (d, sh) => {
    const n = num(d.amount); if (!n) return sh.fail('Enter an amount.');
    S().goals.find(g => g.id === id).adds.push({ id: E.uid(), date: d.date || E.today(), amount: d.out ? -n : n });
    sh.close(); app.commit(); toast(d.out ? `Took out ${usd(n)}` : `Added ${usd(n)}`);
  },
});
actions.goalUndo = ({ id, add }) => { const g = S().goals.find(x => x.id === id), i = g.adds.findIndex(a => a.id === add), [a] = g.adds.splice(i, 1); app.commit(); toast('Removed', 'Undo', () => { g.adds.push(a); app.commit(); }); };
actions.goalDone = ({ id }, sh) => { S().goals.find(g => g.id === id).done = E.today(); sh.close(); app.commit(); toast('Goal reached! 🎉'); };

actions.goalEdit = ({ id }, parent) => {
  const old = id && S().goals.find(g => g.id === id);
  openSheet({
    title: old ? 'Edit goal' : 'New goal', tall: true,
    draft: old ? { ...old, date: old.date || '', link: old.link || '', points: { need: '', have: '', label: '', ...old.points } } : { name: '', emoji: '🎯', target: '', saved: '', date: '', bucket: S().buckets[0]?.id || '', link: '', photo: null, type: '', points: { need: '', have: '', label: '' } },
    body: (d, sh) => `${sh.error ? `<p class="err" role="alert">${esc(sh.error)}</p>` : ''}
      <div class="list"><div class="item"><label for="g-name">Name</label><input id="g-name" data-bind="name" placeholder="New laptop" value="${esc(d.name)}"></div>
        <div class="item"><label for="g-emoji">Emoji</label><input id="g-emoji" data-bind="emoji" maxlength="8" value="${esc(d.emoji)}"></div>
        <div class="item"><label for="g-target">Target</label><input id="g-target" inputmode="decimal" data-bind="target" placeholder="$0" value="${esc(d.target)}"></div>
        ${old ? '' : `<div class="item"><label for="g-saved">Saved already</label><input id="g-saved" inputmode="decimal" data-bind="saved" placeholder="$0" value="${esc(d.saved)}"></div>`}
        <div class="item"><label for="g-date">Target date</label><input id="g-date" type="date" data-bind="date" value="${esc(d.date)}">${d.date ? '<button class="link small" data-act="clearDate">Clear</button>' : ''}</div>
        <div class="item"><label for="g-bucket">Bucket</label><select id="g-bucket" data-bind="bucket"><option value="">None</option>${S().buckets.map(b => `<option value="${esc(b.id)}" ${b.id === d.bucket ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div></div>
      <p class="hint">Leave the date empty if you don't know it yet. Add buckets in Settings.</p>
      <div class="list"><div class="item"><label for="g-link">Product link</label><input id="g-link" type="url" inputmode="url" data-bind="link" placeholder="Optional" value="${esc(d.link)}"></div>
        <button class="item" data-act="photo"><span class="grow" style="color:var(--blue)">${d.photo ? 'Change photo' : 'Add a photo'}</span>${d.photo ? `<img src="${esc(d.photo)}" alt="" style="width:36px;height:36px;border-radius:8px;object-fit:cover">` : ''}</button>${d.photo ? '<button class="item over-text" data-act="noPhoto">Remove photo</button>' : ''}
        <div class="item"><label for="g-type">Kind of purchase</label><select id="g-type" data-bind="type"><option value="">Guess from the name</option>${typeOptions(d.type)}</select></div></div>
      <div class="section"><h3>Points part</h3><span class="small soft">Optional</span></div>
      <div class="list"><div class="item"><label for="g-plabel">What for</label><input id="g-plabel" data-bind="points.label" placeholder="Flight" value="${esc(d.points.label)}"></div><div class="item"><label for="g-pneed">Points needed</label><input id="g-pneed" inputmode="numeric" data-bind="points.need" placeholder="0" value="${esc(d.points.need)}"></div><div class="item"><label for="g-phave">Points I have</label><input id="g-phave" inputmode="numeric" data-bind="points.have" placeholder="0" value="${esc(d.points.have)}"></div></div>
      ${old ? '<button class="btn danger card" data-act="goalDelete">Delete goal</button>' : ''}`,
    acts: {
      clearDate: (_, sh) => { sh.draft.date = ''; sh.refresh(); },
      noPhoto: (_, sh) => { sh.draft.photo = null; sh.refresh(); },
      photo: async (_, sh) => { const f = await pickFile('image/*'); if (!f) return; try { sh.draft.photo = await shrinkPhoto(f); sh.refresh(); } catch { toast("That photo couldn't be read."); } },
      goalDelete: async (_, sh) => { if (!await confirmSheet('Delete goal?', `“${old.name}” and its saved progress will be removed.`, 'Delete goal', true)) return; const s = S(); s.goals = s.goals.filter(g => g.id !== id); sh.close(); if (parent) parent.close(); app.commit(); },
    },
    save: (d, sh) => {
      const target = num(d.target), saved = num(d.saved) || 0, link = d.link.trim();
      if (!d.name.trim()) return sh.fail('Give the goal a name.');
      if (!target) return sh.fail('Enter a target amount.');
      if (link && !/^https?:\/\//i.test(link)) return sh.fail('The link should start with https://');
      const g = { name: d.name.trim(), emoji: d.emoji.trim() || '🎯', target, date: d.date || null, bucket: d.bucket, link, photo: d.photo, type: d.type, points: num(d.points.need) ? { need: num(d.points.need), have: num(d.points.have) || 0, label: d.points.label.trim() } : null };
      if (old) Object.assign(old, g);
      else S().goals.push({ ...g, id: E.uid(), created: E.today(), startSaved: saved, adds: saved ? [{ id: E.uid(), date: E.today(), amount: saved, start: true }] : [], done: null });
      sh.close(); app.commit(); toast(old ? 'Saved' : 'Goal added');
    },
  });
};

// Drag the handle (or use arrow keys) to change priority.
export function dragGoals(view) {
  const keep = () => { const ids = [...view.querySelectorAll('[data-goal]')].map(x => x.dataset.goal); const s = S(); s.goals.sort((a, b) => (ids.indexOf(a.id) + 1 || 999) - (ids.indexOf(b.id) + 1 || 999)); app.commit(); };
  view.addEventListener('pointerdown', e => {
    const h = e.target.closest('.handle'); if (!h) return;
    e.preventDefault();
    const card = h.closest('.goal'); let y0 = e.clientY;
    card.classList.add('drag');
    const move = m => {
      const dy = m.clientY - y0; card.style.transform = `translateY(${dy}px)`;
      const next = card.nextElementSibling, prev = card.previousElementSibling, was = card.offsetTop;
      if (next && dy > next.offsetHeight / 2 + 6) next.after(card); else if (prev && -dy > prev.offsetHeight / 2 + 6) prev.before(card); else return;
      y0 += card.offsetTop - was; card.style.transform = `translateY(${m.clientY - y0}px)`;
    };
    const end = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); keep(); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });
  view.addEventListener('keydown', e => {
    const h = e.target.closest?.('.handle'); if (!h || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); const card = h.closest('.goal'), id = card.dataset.goal;
    if (e.key === 'ArrowUp') card.previousElementSibling?.before(card); else card.nextElementSibling?.after(card);
    keep(); view.querySelector(`[data-goal="${CSS.escape(id)}"] .handle`)?.focus();
  });
}
