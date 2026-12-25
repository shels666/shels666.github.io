'use strict';
/* ---------- общий построитель форм ---------- */
function form(o) { // o: {title, data, fields(), save(F) -> ключ ошибки | undefined, del}
  F = o.data; const parent = sheet && sheet.live ? sheet : null;
  openSheet({ kind: o.kind || 'form', id: o.id, parent, form: o, title: () => T(o.title), view: () => o.fields().filter(Boolean).map(fieldHtml).join('') +
    `<p class="err" role="alert"></p><button class="btn" data-a="fSave">${esc(T('save'))}</button>${o.del ? `<button class="btn bad" data-a="fDel">${esc(T('del'))}</button>` : ''}` });
}
function fieldHtml(f) {
  if (typeof f === 'string') return f;
  const [type, k, label, o = {}] = f, id = 'f_' + k, v = F[k] ?? '', L = o.opt ? opt(label) : esc(T(label)), hint = o.hint ? `<p class="mute small hint">${esc(T(o.hint))}</p>` : '';
  const wrap = x => `<div class="f"><label for="${id}">${L}</label>${x}${hint}</div>`;
  if (type === 'text') return wrap(`<input id="${id}" data-f="${k}" maxlength="${o.max || 80}" value="${esc(v)}" autocomplete="off"${o.num ? ' inputmode="decimal"' : ''}>${o.quick || ''}`);
  if (type === 'area') return wrap(`<textarea id="${id}" data-f="${k}" maxlength="2000">${esc(v)}</textarea>`);
  if (type === 'date' || type === 'time') return wrap(`<input id="${id}" type="${type}" data-f="${k}" value="${esc(v)}"${o.max ? ` max="${o.max}"` : ''}>${o.quick || ''}`);
  if (type === 'select') return wrap(`<select id="${id}" data-f="${k}">${Object.keys(o.items).map(x => `<option value="${esc(x)}"${x === String(v) ? ' selected' : ''}>${esc(o.items[x])}</option>`).join('')}</select>`);
  if (type === 'chips') return `<fieldset class="f"><legend>${L}</legend><div class="chips">${chips(o.items, v, k)}</div>${hint}</fieldset>`;
  if (type === 'toggle') return `<label class="tog f">${L}<input type="checkbox" data-f="${k}" data-c="re"${v ? ' checked' : ''}></label>`;
  if (type === 'times') return `<fieldset class="f"><legend>${L}</legend>${F.times.map((x, i) => `<div class="row"><input type="time" data-f="times" data-i="${i}" value="${esc(x)}" aria-label="${L}">${F.times.length > 1 ? `<button class="ico mute" data-a="delTime" data-v="${i}" aria-label="${esc(T('del'))}">${svg('x')}</button>` : ''}</div>`).join('')}${F.times.length < 8 ? `<button class="link" data-a="addTime">${esc(T('addTime'))}</button>` : ''}</fieldset>`;
}
const quick = a => `<div class="chips hint">${a.map(([v, l, k]) => `<button class="chip" data-a="put" data-f="${k}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
const items = (ks, p = '') => { const o = {}; for (const k of ks) o[k] = T(p + k); return o; };
const rec = id => S.health.find(h => h.id === id);
const upsert = (s, id, d) => { let h = s.health.find(x => x.id === id); if (h) Object.assign(h, d); else s.health.push(h = { id: uid(), ...d }); return h; };
function delRec(id) { return () => confirmBox(T('delRec'), T('del'), () => {
  const ts = S.tasks.filter(t => t.ref === id);
  if (commit(s => { s.health = s.health.filter(h => h.id !== id); s.tasks = s.tasks.filter(t => t.ref !== id); })) { ts.forEach(t => N.cancel(t.id)); closeSheet(true); }
}); }
// Напоминания записи пересоздаются, только если изменились её сроки
function sync(s, h, list) {
  const old = s.tasks.filter(t => t.ref === h.id); old.forEach(t => N.cancel(t.id));
  s.tasks = s.tasks.filter(t => t.ref !== h.id);
  for (const t of list) s.tasks.push({ id: uid(), pet: h.pet, ref: h.id, mode: 'once', days: [], note: '', since: Date.now(), ...t });
}

const vacLab = (h, early) => ({ title: T('types').vaccine + ': ' + h.name, note: early ? T('nextOn', { d: fdY(h.next) }) : '' });
const visLab = h => ({ title: T('types').visit + (h.reason ? ': ' + h.reason : ''), note: [T('visitAt', { d: fd(h.d), t: h.t }), h.clinic].filter(Boolean).join('. ') });
function relabel(s) { for (const t of s.tasks) { const h = t.ref && s.health.find(x => x.id === t.ref); if (h) Object.assign(t, h.kind === 'vac' ? vacLab(h, t.start < h.next) : visLab(h)); } }
/* ---------- прививки ---------- */
function vacForm(id, petId, prev) {
  const h = id && rec(id);
  form({ id, title: h ? 'editVac' : 'addVac', data: h ? { ...h, lead: String(h.lead || 0) } : { name: prev ? prev.name : '', d: prev ? ymd() : '', next: '', note: '', lead: String(prev ? prev.lead : 7), pet: petId },
    fields: () => [
      ['text', 'name', 'vacName', { quick: quick([[T('rabies'), T('rabies'), 'name'], [T('complex'), T('complex'), 'name']]) }],
      ['date', 'd', 'vacDone', { max: ymd(), opt: 1 }],
      ['date', 'next', 'vacNext', { opt: 1, hint: 'vacHint', quick: quick([['1m', T('plus1m'), 'next'], ['12m', T('plus1y'), 'next'], ['36m', T('plus3y'), 'next']]) }],
      ['select', 'lead', 'lead', { items: { 0: T('lead0'), 3: T('lead3'), 7: T('lead7'), 14: T('lead14') } }],
      ['area', 'note', 'note', { opt: 1 }]],
    save: f => {
      const name = f.name.trim(); if (!name) return 'e_what'; if (!f.d && !f.next) return 'e_none'; if (f.d > ymd()) return 'e_future'; if (f.d && f.next && f.next <= f.d) return 'e_next';
      const d = { kind: 'vac', pet: f.pet, name, d: f.d, next: f.next, lead: +f.lead, note: f.note.trim() };
      return commit(s => {
        const o = id && { ...s.health.find(x => x.id === id) }, n = upsert(s, id, d), today = ymd();
        // более свежая запись о той же прививке закрывает прежний срок
        if (d.d) for (const x of s.health) if (x !== n && x.kind === 'vac' && x.pet === n.pet && x.name.toLowerCase() === name.toLowerCase() && x.next && !x.closed && (x.d || '') < d.d) { x.closed = true; sync(s, x, []); }
        if (o && o.next === n.next && o.lead === n.lead && o.name === n.name) return;
        n.closed = false; const l = [];
        if (n.next) { const e = addTo(n.next, -n.lead, 'd'); if (n.lead && e >= today) l.push({ type: 'vaccine', ...vacLab(n, 1), start: e, until: addTo(n.next, -1, 'd'), times: ['10:00'] }); l.push({ type: 'vaccine', ...vacLab(n), start: n.next, times: ['10:00'] }); }
        sync(s, n, l);
      });
    }, del: h && delRec(id) });
}
/* ---------- приёмы ---------- */
function visitForm(id, petId) {
  const h = id && rec(id);
  form({ id, title: 'editVisit', data: h ? { ...h } : { d: ymd(), t: '12:00', clinic: '', reason: '', result: '', pet: petId },
    fields: () => [['date', 'd', 'visDate'], ['time', 't', 'time', { hint: 'visHint' }], ['text', 'reason', 'reason', { opt: 1 }], ['text', 'clinic', 'clinic', { opt: 1 }], ['area', 'result', 'result', { opt: 1 }]],
    save: f => {
      if (!f.d) return 'e_date'; if (!f.t) return 'e_time';
      const d = { kind: 'visit', pet: f.pet, d: f.d, t: f.t, clinic: f.clinic.trim(), reason: f.reason.trim(), result: f.result.trim() };
      return commit(s => {
        const o = id && { ...s.health.find(x => x.id === id) }, n = upsert(s, id, d);
        if (o && ['d', 't', 'clinic', 'reason'].every(k => o[k] === n[k])) return;
        const at = atMs(n.d, n.t), now = Date.now(), l = [], L = visLab(n);
        if (N.web) return sync(s, n, at > now ? [{ type: 'visit', ...L, quiet: true, start: n.d, times: [n.t] }] : []);
        const eve = addTo(n.d, -1, 'd'), b = new Date(at - 72e5);
        if (atMs(eve, '19:00') > now) l.push({ type: 'visit', ...L, quiet: true, start: eve, times: ['19:00'] });
        if (+b > now) l.push({ type: 'visit', ...L, quiet: true, start: ymd(b), times: [p2(b.getHours()) + ':' + p2(b.getMinutes())] });
        sync(s, n, l);
      });
    }, del: h && delRec(id) });
}
/* ---------- проблемы ---------- */
function probForm(id, petId) {
  const h = id && rec(id), diary = h && h.diary || [];
  form({ id, title: 'editProblem', data: h ? { ...h, ok: !!h.end, add: '' } : { name: '', d: ymd(), note: '', add: '', pet: petId },
    fields: () => [['text', 'name', 'probName'], ['date', 'd', 'since', { max: ymd() }], ['area', 'note', 'note', { opt: 1 }], h && ['area', 'add', 'newNote', { opt: 1 }],
      h && diary.length && `<h2>${esc(T('diary'))}</h2><ul class="list f">${[...diary].reverse().map(x => `<li><div class="g"><span>${esc(fdY(x.d))}</span><b class="pre">${esc(x.t)}</b></div></li>`).join('')}</ul>`,
      h && ['toggle', 'ok', 'resolved'], h && F.ok && ['date', 'end', 'date', { max: ymd() }]],
    save: f => {
      if (!f.name.trim()) return 'e_what'; if (!f.d) return 'e_date'; if (f.d > ymd()) return 'e_future';
      const end = f.ok ? f.end || ymd() : ''; if (end > ymd()) return 'e_future';
      return commit(s => { const n = upsert(s, id, { kind: 'prob', pet: f.pet, name: f.name.trim(), d: f.d, note: f.note.trim(), end }); if (f.add.trim()) (n.diary = n.diary || []).push({ d: ymd(), t: f.add.trim() }); });
    }, del: h && delRec(id) });
}
/* ---------- препараты: курс и есть напоминание ---------- */
const stepName = n => ({ 1: 's1', 2: 's2', 3: 's3', 7: 's7' })[n || 1];
function medRule(t) {
  const n = ymd();
  return [t.dose, T(stepName(t.step)).toLowerCase(), t.times.join(', '), t.start > n ? T('fromD', { d: fd(t.start) }) : '', t.until && t.until < n ? T('finished') : t.until ? T('untilD', { d: fd(t.until) }) : ''].filter(Boolean).join(', ');
}
function medForm(id, petId) {
  const t = id && S.tasks.find(x => x.id === id);
  form({ id, title: 'editMed', data: t ? { ...t, times: [...t.times], step: String(t.step || 1), on: !t.off } : { title: '', dose: '', note: '', by: '', times: ['09:00'], step: '1', start: ymd(), until: '', on: true, pet: petId },
    fields: () => [['text', 'title', 'medName'], ['text', 'dose', 'dose', { hint: 'doseHint' }], ['select', 'step', 'step', { items: { 1: T('s1'), 2: T('s2'), 3: T('s3'), 7: T('s7') } }], ['times', 'times', 'time'], ['date', 'start', 'startD'],
      ['date', 'until', 'until', { opt: 1, quick: quick([5, 7, 10, 14].map(n => [n + 'c', T('nDays', { n }), 'until'])) }], ['text', 'note', 'how', { opt: 1, max: 200 }], ['text', 'by', 'by', { opt: 1 }], t && ['toggle', 'on', 'active']],
    save: f => {
      if (!f.title.trim()) return 'e_what'; if (!f.dose.trim()) return 'e_dose';
      const times = [...new Set(f.times.filter(Boolean))].sort(); if (!times.length) return 'e_time';
      if (!f.start) return 'e_date'; if (f.until && f.until < f.start) return 'e_order';
      const d = { type: 'med', mode: 'days', days: [], title: f.title.trim(), dose: f.dose.trim(), note: f.note.trim(), by: f.by.trim(), times, step: +f.step, start: f.start, until: f.until, off: !f.on };
      const ok = commit(s => {
        const now = Date.now(); if (!id) { s.tasks.push({ id: uid(), pet: f.pet, ...d, since: now, made: now }); return; }
        const x = s.tasks.find(y => y.id === id); if (!x) return; const sig = y => JSON.stringify([y.times, y.step || 1, y.start, y.until, !!y.off]);
        if (sig(x) !== sig(d)) { d.since = now; delete x.snooze; } Object.assign(x, d);
      });
      if (ok && id) N.cancel(id);
      return ok;
    }, del: t && (() => confirmBox(T('delTask'), T('del'), () => { if (commit(s => { s.tasks = s.tasks.filter(x => x.id !== id); })) { N.cancel(id); closeSheet(true); } })) });
}
function editAny(id) {
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  if (t.type === 'med') return medForm(id);
  const h = t.ref && rec(t.ref); if (h) return editRec(h);
  taskForm(id);
}
const editRec = h => ({ vac: vacForm, visit: visitForm, prob: probForm })[h.kind](h.id);

/* ---------- карточка питомца ---------- */
let sub = 'health';
const li = (emo, a, id, b, sp, cls) => `<li><span class="emo">${emo}</span><button class="g" data-a="${a}" data-id="${esc(id)}"><b>${esc(b)}</b><span class="${cls || ''}">${esc(sp)}</span></button></li>`;
const sect = (h, rows, a, l, id) => `<h2>${esc(T(h))}</h2>${rows.length ? '<ul class="list">' + rows.join('') + '</ul>' : `<p class="mute">${esc(T('nothing'))}</p>`}<button class="btn alt" data-a="${a}" data-id="${esc(id)}">${esc(T(l))}</button>`;
function vacText(h) {
  const late = h.next && !h.closed && h.next < ymd();
  return [[h.d && T('given', { d: fdY(h.d) }), h.next && !h.closed && T(late ? 'overdue' : 'nextOn', { d: fdY(h.next) })].filter(Boolean).join(', '), late ? 'late' : ''];
}
const isPlan = h => atMs(h.d, h.t || '00:00') > Date.now();
const visText = h => [fdY(h.d) + (isPlan(h) ? ' ' + h.t : ''), h.clinic, isPlan(h) ? T('planned') : (h.result || '').slice(0, 90)].filter(Boolean).join(', ');
const PANE = {
  health(p) {
    const mine = k => S.health.filter(h => h.pet === p.id && h.kind === k), desc = k => (a, b) => (b[k] || '') < (a[k] || '') ? -1 : 1;
    const prob = mine('prob').sort((a, b) => !!a.end - !!b.end || desc('d')(a, b));
    const med = S.tasks.filter(t => t.pet === p.id && t.type === 'med').sort((a, b) => (a.until || '9') < (b.until || '9') ? 1 : -1);
    const now = Date.now(); let miss = 0;
    const ml = med.map(t => { const c = course(S, t, now), dn = t.until && t.until < ymd(); if (!dn) miss += c.miss;
      return li(TYPES.med, 'med', t.id, t.title, [medRule(t), t.off && T('off'), c.total ? T('taken', { a: c.done, b: c.total }) : '', c.miss ? T('missed', { n: c.miss }) : ''].filter(Boolean).join(', ')); });
    const vac = mine('vac').sort((a, b) => !!a.closed - !!b.closed || ((a.closed ? b.d : a.next || '9') < (b.closed ? a.d : b.next || '9') ? -1 : 1));
    return sect('problems', prob.map(h => li(h.end ? '✅' : '🩹', 'rec', h.id, h.name, h.end ? T('resolvedOn', { d: fdY(h.end) }) : T('probSince', { d: fdY(h.d) }))), 'addProb', 'addProblem', p.id) +
      sect('meds', ml, 'addMed', 'addMed', p.id) + (miss ? `<p class="mute small hint">${esc(T('missHint'))}</p>` : '') +
      sect('vaccines', vac.map(h => { const [x, c] = vacText(h); return li(TYPES.vaccine, 'rec', h.id, h.name, x, c); }), 'addVac', 'addVac', p.id) +
      sect('visits', mine('visit').sort(desc('d')).map(h => li(TYPES.visit, 'rec', h.id, h.reason || T('types').visit, visText(h))), 'addVisit', 'addVisit', p.id);
  },
  foodTab(p) {
    const d = p.diet || {}, food = S.foods.find(f => f.id === d.food), r = portion(p, food, Date.now()), n = d.meals || 2;
    const g = x => Math.max(1, x < 50 ? Math.round(x) : Math.round(x / 5) * 5), rng = a => { const x = g(a[0]), y = g(a[1] ?? a[0]); return x === y ? '' + x : x + '–' + y; };
    const line = (src, a, big) => `<div class="por${big ? ' big' : ''}"><b>${esc(T('perDay', { g: rng(a) }))}</b><span>${esc(T('perMeal', { n, g: rng(a.map(x => x / n)) }))}</span><small>${esc(T(src))}</small></div>`;
    let main = null, o = `<h2>${esc(T('portion'))}</h2><p class="mute">${esc(food ? food.name : T('noFood'))}</p>`;
    if (d.manual > 0) { main = [d.manual]; o += line('srcManual', main, 1); }
    else {
      if (r.byTable) { main = [r.byTable]; o += line('srcTable', main, 1); }
      if (r.byKcal) { o += line('srcKcal', r.byKcal, !main); main = main || r.byKcal; }
      if (r.why) o += `<p>${esc(T('w_' + r.why))}</p>`;
      if (r.kcal) o += `<p class="mute">${esc(T('need', { k: r.kcal[0] === r.kcal[1] ? r.kcal[0] : r.kcal.join('–') }))}</p>`;
      for (const k of ['apart', 'outside']) if (r[k]) o += `<p class="${k === 'apart' ? 'err' : 'mute'}">${esc(T(k))}</p>`;
      if (r.young && main) o += `<p class="err">${esc(T('youngNote'))}</p>`;
      if (r.old) o += `<p class="mute">${esc(T('oldWeight'))}</p>`;
      if (main) o += `<p class="mute">${esc(T('portionNote'))}</p>`;
    }
    PANE.meal = main ? { g: rng(main.map(x => x / n)), n } : null;
    o += `<button class="btn${main ? ' alt' : ''}" data-a="diet" data-id="${esc(p.id)}">${esc(T('setPortion'))}</button>`;
    if (food) o += `<button class="btn alt" data-a="food" data-id="${esc(food.id)}">${esc(T('edit') + ': ' + food.name)}</button>`;
    o += `<button class="btn alt" data-a="food" data-pet="${esc(p.id)}">${esc(T('addFood'))}</button>`;
    if (main) o += `<button class="btn alt" data-a="feedRem" data-id="${esc(p.id)}">${esc(T('feedRem'))}</button>`;
    if (r.kcal) o += `<details class="mute small"><summary>${esc(T('more'))}</summary>${esc(T('moreText'))}</details>`;
    const w = wsort(p);
    return o + `<h2>${esc(T('weights'))}</h2>${w.length ? '<ul class="list">' + w.map((x, i) => { const df = w[i + 1] ? Math.round((x.kg - w[i + 1].kg) * 1000) / 1000 : 0; return `<li><div class="g"><b>${esc(kg(x.kg))} ${S.lang === 'en' ? 'kg' : 'кг'}</b><span>${esc(fdY(x.d))}${df ? ', ' + (df > 0 ? '+' : '−') + esc(kg(Math.abs(df))) : ''}</span></div><button class="ico mute" data-a="delW" data-id="${esc(p.id)}" data-k="${esc(x.id)}" aria-label="${esc(T('del'))}">${svg('x')}</button></li>`; }).join('') + '</ul>' : `<p class="mute">${esc(T('noWeights'))}</p>`}
    <button class="btn alt" data-a="addW" data-id="${esc(p.id)}">${esc(T('addWeight'))}</button>`;
  },
  care(p) {
    const tk = S.tasks.filter(t => t.pet === p.id && !t.ref && t.type !== 'med'), lg = S.log.filter(l => l.pet === p.id).sort((a, b) => b.at - a.at).slice(0, 40);
    return `<h2>${esc(T('reminders'))}</h2>${tk.length ? taskList(tk) : ''}<button class="btn alt" data-a="newTask" data-id="${esc(p.id)}">${esc(T('addTask'))}</button>
    <h2>${esc(T('history'))}</h2>${lg.length ? '<ul class="list">' + lg.map(l => logRow(l)).join('') + '</ul>' : `<p class="mute">${esc(T('noHistory'))}</p>`}`;
  }
};
function petSheet(id) {
  openSheet({ live: 1, title: () => T('pets'), right: () => `<button class="ico" data-a="editPet" data-id="${esc(id)}" aria-label="${esc(T('edit'))}">${svg('edit')}</button>`, view() {
    const p = pet(id); if (!p) return null;
    return `<div class="head">${ava(p, 1)}<div><h1>${esc(p.name)}</h1><span class="mute">${esc(about(p))}</span>${p.birth ? `<br><span class="mute small">${esc(fdY(p.birth))}</span>` : ''}</div></div>
    <div class="seg">${['health', 'foodTab', 'care'].map(k => `<button class="chip" data-a="sub" data-v="${k}" aria-pressed="${sub === k}">${esc(T(k))}</button>`).join('')}</div>` + PANE[sub](p);
  } });
}
/* ---------- корм ---------- */
function dietForm(id) {
  const p = pet(id), d = p.diet || {}, dc = p.species === 'dog' || p.species === 'cat', fs = { '': T('noFood') }; S.foods.forEach(f => fs[f.id] = f.name);
  form({ id, title: 'setPortion', data: { food: d.food || '', neut: d.neut || '', cond: d.cond || 'normal', meals: String(d.meals || 2), manual: d.manual ? String(d.manual) : '' },
    fields: () => [['select', 'food', 'food', { items: fs }], dc && ['chips', 'neut', 'neut', { items: { y: esc(T('yes')), n: esc(T('no')) } }], dc && ['chips', 'cond', 'cond', { items: { normal: esc(T('c_normal')), calm: esc(T('c_calm')), special: esc(T('c_special')) } }],
      ['select', 'meals', 'meals', { items: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' } }], ['text', 'manual', 'manual', { opt: 1, num: 1, hint: 'manualHint' }]],
    save: f => { const m = f.manual.trim() ? num(f.manual) : 0; if (isNaN(m)) return 'e_manual';
      return commit(s => { s.pets.find(x => x.id === id).diet = { food: f.food, neut: f.neut, cond: f.cond, meals: +f.meals, manual: m }; }); } });
}
function foodForm(id, petId) {
  const x = id && S.foods.find(f => f.id === id);
  form({ id, kind: 'food', title: x ? 'editFood' : 'addFood', data: { name: x ? x.name : '', kcal: x && x.kcal ? String(x.kcal) : '', unit: 'kcal100', w: x ? (x.table || []).map(r => String(r.w)) : [], g: x ? (x.table || []).map(r => String(r.g)) : [] },
    fields: () => [`<button class="btn alt" data-a="shot">${esc(T('scan'))}</button><button class="btn alt" data-a="shotG">${esc(T('gallery'))}</button><input type="file" accept="image/*" capture="environment" id="cam" data-c="label" hidden><input type="file" accept="image/*" id="gal" data-c="label" hidden>`,
      F.shot && `<img class="shot" src="${F.shot}" alt="">`, F.found && `<p class="found">${esc(F.found)}</p>`, F.odd && `<p class="err">${esc(T('odd'))}</p>`, F.raw && `<details class="mute small f"><summary>${esc(T('rawText'))}</summary><div class="pre">${esc(F.raw)}</div></details>`,
      '<br>', ['text', 'name', 'foodName'], ['text', 'kcal', 'kcal', { num: 1, opt: 1 }], ['chips', 'unit', 'units', { items: { kcal100: esc(T('kcal100')), kcalkg: esc(T('kcalkg')), kj100: esc(T('kj100')), mjkg: esc(T('mjkg')) } }],
      `<fieldset class="f"><legend>${opt('table')}</legend><p class="mute small">${esc(T('tableHint'))}</p>${F.w.length ? `<div class="row small mute"><span>${esc(T('rowW'))}</span><span>${esc(T('rowG'))}</span><span class="gapx"></span></div>` : ''}${F.w.map((v, i) => `<div class="row"><input data-f="w" data-i="${i}" inputmode="decimal" value="${esc(v)}" aria-label="${esc(T('rowW'))}"><input data-f="g" data-i="${i}" inputmode="decimal" value="${esc(F.g[i])}" aria-label="${esc(T('rowG'))}"><button class="ico mute" data-a="delRow" data-v="${i}" aria-label="${esc(T('del'))}">${svg('x')}</button></div>`).join('')}<button class="link" data-a="addRow">${esc(T('addRow'))}</button></fieldset>`],
    save: f => {
      if (!f.name.trim()) return 'e_what';
      let kc = 0; if (f.kcal.trim()) { kc = +f.kcal.trim().replace(/\s/g, '').replace(',', '.') * UNITS[f.unit]; if (!(kc >= 20 && kc <= 700)) return 'e_kcal'; kc = Math.round(kc * 10) / 10; }
      const table = []; for (let i = 0; i < f.w.length; i++) { if (!f.w[i].trim() && !f.g[i].trim()) continue; const w = num(f.w[i]), g = num(f.g[i]); if (isNaN(w) || isNaN(g) || table.some(r => r.w === w)) return 'e_row'; table.push({ w, g }); }
      if (!kc && !table.length) return 'e_info';
      table.sort((a, b) => a.w - b.w);
      return commit(s => { const d = { name: f.name.trim(), kcal: kc, table }; if (id) Object.assign(s.foods.find(q => q.id === id), d); else { const n = uid(); s.foods.push({ id: n, ...d }); const p = s.pets.find(q => q.id === petId); if (p) p.diet = { ...(p.diet || {}), food: n }; } });
    }, del: x && (() => confirmBox(T('delFood'), T('del'), () => { if (commit(s => { s.foods = s.foods.filter(f => f.id !== id); s.pets.forEach(p => { if (p.diet && p.diet.food === id) p.diet.food = ''; }); })) closeSheet(true); })) });
}
/* ---------- распознавание, всё на телефоне ---------- */
let ocr = null, O = null;
function killOcr() { if (ocr) { ocr.then(w => w.terminate(), () => {}); ocr = null; } }
const bytes = async n => { if (N.bytes) return N.bytes(n); const b = atob(N.asset(n)); if (!b) throw Error(n); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
function getOcr() {
  return ocr = ocr || (async () => {
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr-lib.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const url = URL.createObjectURL(new Blob([await bytes('worker.js')], { type: 'text/javascript' }));
    const w = await Tesseract.createWorker(await Promise.all([S.lang === 'uk' ? 'ukr' : 'rus', 'eng'].map(async code => ({ code, data: await bytes(code + '.bin') }))), 1, { workerPath: url, workerBlobURL: false, cacheMethod: 'none' });
    URL.revokeObjectURL(url); await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w;
  })();
}
async function openShot(file) {
  const u = URL.createObjectURL(file), im = new Image();
  try { im.src = u; await im.decode(); const k = Math.min(1, 2600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); O = { c, r: null }; }
  finally { URL.revokeObjectURL(u); }
  openSheet({ kind: 'ocr', parent: sheet, title: () => T('scan'), view: () => `<p><b>${esc(T('crop'))}</b><br><span class="mute small">${esc(T('cropHint'))}</span></p><div id="crop"><i hidden></i></div><p class="err" role="alert"></p><button class="btn" data-a="ocrRun">${esc(T('readIt'))}</button><button class="btn alt" data-a="ocrTurn">${esc(T('rotate'))}</button>` });
  mountCrop();
}
function mountCrop() {
  const e = $('#crop'), i = e.querySelector('i'); O.c.className = 'cv'; e.prepend(O.c); let a = null;
  const at = ev => { const b = e.getBoundingClientRect(); return [Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (ev.clientY - b.top) / b.height))]; };
  e.onpointerdown = ev => { a = at(ev); O.r = null; i.hidden = true; e.setPointerCapture(ev.pointerId); };
  e.onpointermove = ev => { if (!a) return; const b = at(ev), r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; O.r = r[2] > .03 && r[3] > .01 ? r : null; i.hidden = !O.r; i.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%`; };
  e.onpointerup = e.onpointercancel = () => { a = null; };
}
// Вырезаем участок, увеличиваем мелкий текст, убираем цвет и растягиваем контраст
function prep() {
  const r = O.r || [0, 0, 1, 1], w = O.c.width * r[2], h = O.c.height * r[3], k = Math.min(3, Math.max(.5, 1800 / Math.max(w, h))), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(O.c, O.c.width * r[0], O.c.height * r[1], w, h, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, H = new Uint32Array(256), n = p.length / 4; let sum = 0;
  for (let i = 0; i < p.length; i += 4) { const g = (p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8; p[i] = g; H[g]++; sum += g; }
  let lo = 0, hi = 255, q = 0; while ((q += H[lo]) < n * .02) lo++; q = 0; while ((q += H[hi]) < n * .02) hi--;
  const s = 255 / Math.max(20, hi - lo), inv = sum / n < 100; // светлый текст на тёмном
  for (let i = 0; i < p.length; i += 4) { let g = Math.max(0, Math.min(255, (p[i] - lo) * s)); if (inv) g = 255 - g; p[i] = p[i + 1] = p[i + 2] = g; }
  x.putImageData(d, 0, 0); return c;
}
async function runOcr(btn) {
  if (O.busy) return; O.busy = true; btn.textContent = T('reading'); btn.disabled = true; const me = sheet;
  try {
    const c = prep(); await new Promise(r => setTimeout(r, 30));
    const w = await getOcr(), { data } = await w.recognize(c); if (sheet !== me) return;
    const x = parseLabel(data.text), got = [x.kcal && `${x.kcal} ${T('kcal100')}`, x.table.length && T('fRows', { n: x.table.length })].filter(Boolean);
    if (x.kcal) { F.kcal = String(x.kcal); F.unit = 'kcal100'; } if (x.table.length) { F.w = x.table.map(r => String(r.w)); F.g = x.table.map(r => String(r.g)); F.odd = x.odd; }
    F.found = got.length ? T('found', { x: got.join(', ') }) : T('notFound'); F.raw = data.text.trim();
    const v = document.createElement('canvas'), k = Math.min(1, 900 / c.width); v.width = c.width * k; v.height = c.height * k; v.getContext('2d').drawImage(c, 0, 0, v.width, v.height); F.shot = v.toDataURL('image/jpeg', .8);
    O = null; closeSheet(true, true);
  } catch (e) { console.error(e); killOcr(); if (sheet === me) { fail('e_ocr'); btn.textContent = T('readIt'); btn.disabled = false; } } finally { if (O) O.busy = false; }
}
function onNoApp() { toast(T('e_cam')); }

/* ---------- о приложении ---------- */
const VERSION = '0.5', AB = { pets: '🐾', reminders: '⏰', health: '🩺', med: '💊', food: '🥣', cal: '📅' };
A.about = () => openSheet({ kind: 'about', title: () => T('about'), view: () => `<h1>${esc(T('appName'))}</h1><p>${esc(T('ab_intro'))}</p><p class="mute small">${esc(T('version'))} ${VERSION}</p>
  <ul class="list">${T('ab').map(([k, h, t]) => `<li><span class="emo">${AB[k]}</span><div class="g"><b>${esc(h)}</b><span>${esc(t)}</span></div></li>`).join('')}</ul>
  ${['priv', 'vet', 'lic'].map(k => `<h2>${esc(T('ab_' + k))}</h2><p class="mute">${esc(T('ab_' + k + 'T'))}</p>`).join('')}` });

/* ---------- календарь ---------- */
let cal = { m: ymd().slice(0, 7), d: ymd() };
function dayItems(d) {
  const now = Date.now(), today = ymd(), o = [];
  for (const h of S.health) {
    if (h.kind === 'vac') { if (h.d === d) o.push([h.pet, TYPES.vaccine, 'rec', h.id, h.name, T('given', { d: fd(h.d) })]); if (h.next === d && !h.closed) o.push([h.pet, TYPES.vaccine, 'rec', h.id, h.name, T('vacNext')]); }
    if (h.kind === 'visit' && h.d === d) o.push([h.pet, TYPES.visit, 'rec', h.id, h.reason || T('types').visit, h.t + (h.clinic ? ', ' + h.clinic : '')]);
    if (h.kind === 'prob' && h.d === d) o.push([h.pet, '🩹', 'rec', h.id, h.name, T('problems')]);
  }
  const rare = d < today ? [] : dueOn(S, d, now).filter(x => !x.t.ref);
  for (const x of rare) if (x.t.mode !== 'days' || (x.t.step || 1) > 1) o.push([x.t.pet, TYPES[x.t.type], 'editTask', x.t.id, nameOf(x.t), x.key.slice(11)]);
  o.daily = rare.filter(x => x.t.mode === 'days' && (x.t.step || 1) === 1).map(x => [x.t.pet, TYPES[x.t.type], 'editTask', x.t.id, nameOf(x.t), x.key.slice(11)]);
  return o;
}
V.calendar = () => {
  const [y, m] = cal.m.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), pad = (first.getDay() + 6) % 7, today = ymd();
  const name = new Intl.DateTimeFormat(loc(), { month: 'long' }).format(first);
  let o = `<div class="top"><h1>${esc(name[0].toUpperCase() + name.slice(1) + ' ' + y)}</h1><button class="ico" data-a="mon" data-v="-1" aria-label="${esc(T('prevM'))}">${svg('back')}</button><button class="ico" data-a="mon" data-v="1" aria-label="${esc(T('nextM'))}">${svg('next')}</button></div><div class="cal">`;
  for (let i = 1; i <= 7; i++) o += `<span>${esc(fd(new Date(2024, 0, i), { weekday: 'short' }))}</span>`;
  o += '<i></i>'.repeat(pad);
  for (let i = 1; i <= n; i++) { const d = cal.m + '-' + p2(i), ps = [...new Set(dayItems(d).map(x => x[0]))].slice(0, 4);
    o += `<button data-a="day" data-v="${d}" class="${d === today ? 'td' : ''}" aria-pressed="${d === cal.d}" aria-label="${esc(fd(d))}">${i}<em>${ps.map(q => `<u style="background:${col(pet(q))}"></u>`).join('')}</em></button>`; }
  const it = dayItems(cal.d), all = [...it, ...it.daily], lg = S.log.filter(l => ymd(l.at) === cal.d).sort((a, b) => b.at - a.at);
  o += `</div><h2>${esc(fd(cal.d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>`;
  if (!all.length && !lg.length) o += `<p class="mute">${esc(T('calEmpty'))}</p>`;
  if (all.length) o += '<ul class="list">' + all.map(x => li(x[1], x[2], x[3], x[4], [(pet(x[0]) || {}).name, x[5]].filter(Boolean).join(', '))).join('') + '</ul>';
  if (lg.length) o += `<h2>${esc(T('history'))}</h2><ul class="list">` + lg.map(l => logRow(l)).join('') + '</ul>';
  return o;
};

Object.assign(A, {
  fSave: () => { grab(); const bd = badDates(); if (bd) return fail(bd); const r = sheet.form.save(F); if (typeof r === 'string' && I18N.en[r]) return fail(r); if (r) { closeSheet(true); if (S.tasks.some(t => !t.off && !t.ended) && !JSON.parse(N.status()).notif) N.askNotif(false); } },
  fDel: () => sheet.form.del(),
  put: e => { grab(); let v = e.v; const a = /^(\d+)([mc])$/.exec(v); // сдвиг дат: месяцы от прививки, дни курса от начала
    if (a) v = a[2] === 'm' ? addTo(F.d || ymd(), +a[1], 'm') : addTo(F.start || ymd(), +a[1] - 1, 'd'); F[e.f] = v; dirty = true; drawSheet(); },
  sub: e => { sub = e.v; drawSheet(); }, rec: e => editRec(rec(e.id)), med: e => medForm(e.id),
  addProb: e => probForm(null, e.id), addMed: e => medForm(null, e.id), addVac: e => vacForm(null, e.id), addVisit: e => visitForm(null, e.id),
  diet: e => dietForm(e.id), food: e => foodForm(e.id, e.pet),
  feedRem: e => { const m = PANE.meal, p = pet(e.id), f = S.foods.find(x => x.id === (p.diet || {}).food), t = { 1: ['09:00'], 2: ['08:00', '18:00'], 3: ['08:00', '13:00', '19:00'], 4: ['07:00', '12:00', '17:00', '21:00'], 5: ['07:00', '10:30', '14:00', '17:30', '21:00'], 6: ['07:00', '10:00', '13:00', '16:00', '19:00', '22:00'] };
    taskForm(null, e.id, { type: 'feed', times: [...t[m.n]], note: m.g + ' ' + (S.lang === 'en' ? 'g' : 'г') + (f ? ', ' + f.name : '') }); },
  shot: () => $('#cam').click(), shotG: () => $('#gal').click(), addRow: () => { grab(); F.w.push(''); F.g.push(''); dirty = true; drawSheet(); }, delRow: e => { grab(); F.w.splice(+e.v, 1); F.g.splice(+e.v, 1); dirty = true; drawSheet(); },
  ocrRun: () => runOcr($('[data-a=ocrRun]')), ocrTurn: () => { const s = O.c, c = document.createElement('canvas'); c.width = s.height; c.height = s.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(s, 0, 0); O.c = c; O.r = null; drawSheet(); mountCrop(); },
  mon: e => { cal.m = addTo(cal.m + '-01', +e.v, 'm').slice(0, 7); cal.d = cal.m === ymd().slice(0, 7) ? ymd() : cal.m + '-01'; render(); }, day: e => { cal.d = e.v; render(); }
});
document.addEventListener('change', async ev => {
  const e = ev.target, c = e.dataset.c;
  if (c === 're') { grab(); dirty = true; drawSheet(); }
  if (c === 'label') { const f = e.files[0]; if (!f) return; e.value = ''; grab(); try { await openShot(f); } catch (x) { toast(T('e_photo')); } }
});
S = read(); render();
setInterval(() => { if (tab === 'today' && !document.hidden && !dlg && !sheet) render(); }, 30000);
