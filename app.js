'use strict';
const N = window.Native, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let S, tab = 'today', sheet = null, dlg = null, dirty = false, tm;
const LANGS = { uk: 'Українська', ru: 'Русский', en: 'English' };
const T = (k, v) => { let s = I18N[S.lang][k]; for (const x in v) s = s.replace('{' + x + '}', () => v[x]); return s; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const loc = () => S.lang === 'en' ? 'en-GB' : S.lang;
const fd = (s, o) => new Intl.DateTimeFormat(loc(), o || { day: 'numeric', month: 'long' }).format(typeof s === 'string' ? day(s) : s);
const fdY = s => fd(s, { day: 'numeric', month: 'short', year: 'numeric' });
const fk = k => { const d = k.slice(0, 10), n = ymd(); return (d === n ? '' : fd(d, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ') + k.slice(11); };
const kg = n => new Intl.NumberFormat(loc(), { maximumFractionDigits: 3 }).format(n);
const pet = id => S.pets.find(p => p.id === id);
const col = p => 'var(--c' + ((p && +p.color || 0) % 6) + ')';
const nameOf = t => t.title || I18N[S.lang].types[t.type] || T('types').other;
const ICO = {
  today: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.3l2.4 2.4 4.6-5"/>', calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', next: '<path d="M9 5l7 7-7 7"/>', pets: '<path d="M12 12c-3 0-5 3-5 5 0 3 3 2 5 2s5 1 5-2c0-2-2-5-5-5z"/><circle cx="5" cy="11" r="1.5"/><circle cx="9.3" cy="6.5" r="1.7"/><circle cx="14.7" cy="6.5" r="1.7"/><circle cx="19" cy="11" r="1.5"/>',
  reminders: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

function read() {
  const s = JSON.parse(N.load() || '{}');
  s.rev = s.rev || 0; s.pets = s.pets || []; s.tasks = s.tasks || []; s.log = s.log || []; s.health = s.health || []; s.foods = s.foods || [];
  if (!I18N[s.lang]) { const l = (navigator.language || '').slice(0, 2); s.lang = I18N[l] ? l : 'en'; }
  return s;
}
// Меняем копию и сохраняем; если уведомление успело изменить данные, повторяем правку на свежих.
function commit(fn) {
  for (let i = 0; i < 3; i++) {
    const s = read(); s.lang = S.lang;
    const r = fn(s);
    if (s.log.length > 3000) s.log = s.log.slice(-3000);
    const d = I18N[s.lang];
    s.ui = { done: d.done, snooze: d.snooze, types: d.types, channel: d.channel, test: d.testMsg };
    const rev = N.save(JSON.stringify(s));
    if (rev >= 0) { s.rev = rev; S = s; return r === undefined ? true : r; }
    if (rev !== -1) break;
  }
  toast(T('e_save')); return false;
}
function reloadState() { S = read(); render(); if (sheet && sheet.live) drawSheet(); }

function toast(msg, act, fn) {
  const e = $('#toast'); e.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`;
  if (act) e.querySelector('button').onclick = () => { e.className = ''; fn(); };
  e.className = 'on'; clearTimeout(tm); tm = setTimeout(() => e.className = '', act ? 6000 : 4000);
}
function ask(title, text, btns) {
  dlg = btns; layer(); const e = $('#dlg'); e.hidden = false;
  e.innerHTML = `<div role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p class="mute">${esc(text)}</p>${btns.map((b, i) => `<button class="btn ${b[2] || ''}" data-a="dlg" data-i="${i}">${esc(b[0])}</button>`).join('')}</div>`;
}
const closeDlg = () => { dlg = null; layer(); $('#dlg').hidden = true; $('#dlg').innerHTML = ''; };
const confirmBox = (text, yes, fn) => ask(text, '', [[yes, fn, ''], [T('cancel'), null, 'alt']]);

function openSheet(o) { layer(); sheet = o; dirty = false; drawSheet(); $('#sheet').scrollTop = 0; }
function drawSheet() {
  const e = $('#sheet'); e.hidden = !sheet; if (!sheet) { layer(); e.innerHTML = ''; return; }
  const top = e.scrollTop, h = sheet.view(); if (h === null) return closeSheet(true);
  e.innerHTML = `<header><button class="ico" data-a="close" aria-label="${esc(T('back'))}">${svg('back')}</button><b>${esc(sheet.title())}</b>${sheet.right ? sheet.right() : ''}</header><div>${h}</div>`;
  e.scrollTop = top;
}
function closeSheet(force, keep) {
  if (dirty && !force) return confirmBox(T('discard'), T('discardYes'), () => closeSheet(true));
  const p = sheet && sheet.parent; sheet = null; dirty = false; if (p) { openSheet(p); dirty = !!keep; } else { drawSheet(); killOcr(); } render();
}
function goBack() {
  if (dlg) { closeDlg(); return true; }
  if (sheet) { closeSheet(); return true; }
  if (tab !== 'today') { tab = 'today'; render(); return true; }
  return false;
}
function onExported(ok) { toast(T(ok ? 'expOk' : 'expNo')); }

/* ---------- экраны ---------- */
const V = {
  today() {
    const now = Date.now(), d = ymd(now);
    const h = fd(d, { weekday: 'long', day: 'numeric', month: 'long' });
    let o = (N.banner ? N.banner() : '') + `<div class="top"><h1>${esc(h[0].toUpperCase() + h.slice(1))}</h1><button class="ico" data-a="tab" data-id="settings" aria-label="${esc(T('settings'))}">${svg('settings')}</button></div>`;
    if (!S.pets.length) return o + `<p class="mute">${esc(T('noPets'))}</p><button class="btn" data-a="newPet">${esc(T('addPet'))}</button>`;
    if (S.tasks.length && !JSON.parse(N.status()).notif) o += `<p class="err">${esc(T('nOffToday'))}</p><button class="btn" data-a="allow">${esc(T('n_allow'))}</button><br>`;
    const due = dueOn(S, d, now), log = S.log.filter(l => ymd(l.at) === d).sort((a, b) => b.at - a.at);
    if (due.length) {
      let put = false; o += '<ul class="leash">';
      const mark = () => { put = true; return `<li class="now"><em>${esc(T('now'))}</em><i></i></li>`; };
      for (const x of due) {
        if (!put && x.at > now) o += mark();
        const p = pet(x.t.pet), old = x.key.slice(0, 10) < d, z = x.t.snooze, sn = z && z.key === x.key && z.until > now;
        const sub = sn ? T('snoozedTo', { d: new Date(z.until).toTimeString().slice(0, 5) }) : old ? T('sinceD', { d: fd(x.key.slice(0, 10)) }) : '';
        o += `<li style="--k:${col(p)}"><span class="t">${x.key.slice(11)}</span><i class="dot"></i><button class="what" data-a="act" data-id="${esc(x.t.id)}" data-k="${esc(x.key)}"><b>${esc(nameOf(x.t))}</b><span>${esc([p && p.name, x.t.dose].filter(Boolean).join(', '))}</span>${sub ? ` <span class="${old && !sn ? 'late' : ''}">${esc(sub)}</span>` : ''}</button><button class="check" data-a="done" data-id="${esc(x.t.id)}" data-k="${esc(x.key)}" aria-label="${esc(T('done') + ': ' + nameOf(x.t))}"></button></li>`;
      }
      if (!put) o += mark();
      o += '</ul>';
    } else if (!S.tasks.length) o += `<p class="mute">${esc(T('noTasks'))}</p><button class="btn" data-a="newTask">${esc(T('addTask'))}</button>`;
    else o += `<p class="mute">${esc(T(log.length ? 'allDone' : 'freeDay'))}</p>`;
    let up = [];
    for (let i = 1; i <= 7; i++) up = up.concat(dueOn(S, addTo(d, i, 'd'), now).filter(x => x.t.mode !== 'days'));
    if (up.length) o += `<h2>${esc(T('upcoming'))}</h2><ul class="list">` + up.map(x => `<li><span class="emo">${TYPES[x.t.type] || TYPES.other}</span><button class="g" data-a="act" data-id="${esc(x.t.id)}" data-k="${esc(x.key)}"><b>${esc(nameOf(x.t))}</b><span>${esc((pet(x.t.pet) || {}).name)}, ${esc(fk(x.key))}</span></button></li>`).join('') + '</ul>';
    if (log.length) o += `<h2>${esc(T('doneToday'))}</h2><ul class="list">` + log.map(l => logRow(l, true)).join('') + '</ul>';
    return o;
  },
  pets() {
    return `<h1>${esc(T('pets'))}</h1>` + (S.pets.length ? '' : `<p class="mute">${esc(T('noPets'))}</p>`) +
      S.pets.map(p => `<button class="pet" data-a="pet" data-id="${esc(p.id)}">${ava(p)}<span><b>${esc(p.name)}</b><span class="mute">${esc(about(p))}</span></span></button>`).join('') +
      `<button class="btn fab" data-a="newPet">${esc(T('addPet'))}</button>`;
  },
  reminders() {
    let o = `<h1>${esc(T('reminders'))}</h1>`;
    if (!S.pets.length) return o + `<p class="mute">${esc(T('noPets'))}</p><button class="btn" data-a="newPet">${esc(T('addPet'))}</button>`;
    if (!S.tasks.length) o += `<p class="mute">${esc(T('noTasks'))}</p>`;
    for (const p of S.pets) { const l = S.tasks.filter(t => t.pet === p.id && !(t.ref && t.ended)); if (l.length) o += `<h2>${esc(p.name)}</h2>` + taskList(l); }
    return o + `<button class="btn fab" data-a="newTask">${esc(T('addTask'))}</button>`;
  },
  settings() {
    const st = JSON.parse(N.status());
    return `<div class="top"><button class="ico" data-a="tab" data-id="today" aria-label="${esc(T('back'))}">${svg('back')}</button><h1>${esc(T('settings'))}</h1></div><div class="f"><label for="lang">${esc(T('lang'))}</label><select id="lang" data-c="lang">${Object.keys(LANGS).map(l => `<option value="${l}"${l === S.lang ? ' selected' : ''}>${LANGS[l]}</option>`).join('')}</select></div>
    ${N.web ? '' : `<h2>${esc(T('notif'))}</h2><p class="${st.notif ? 'mute' : 'err'}">${esc(T(st.notif ? 'n_on' : 'n_off'))}</p>${st.notif ? '' : `<button class="btn" data-a="allow">${esc(T('n_allow'))}</button><br>`}
    ${st.exact ? '' : `<p class="err">${esc(T('exact_off'))}</p>`}<p class="mute">${esc(T(st.battery ? 'bat_on' : 'bat_off'))}</p>
    <button class="btn alt" data-a="test">${esc(T('testBtn'))}</button>${st.battery ? '' : `<button class="btn alt" data-a="battery">${esc(T('bat_btn'))}</button>`}`}
    <h2>${esc(T('backup'))}</h2><p class="mute">${esc(T('backupText'))}</p><button class="btn alt" data-a="export">${esc(T('exp'))}</button><button class="btn alt" data-a="import">${esc(T('imp'))}</button><input type="file" id="imp" data-c="import" hidden>
    <h2>${esc(T('about'))}</h2><p class="mute">${esc(T('ab_intro'))}</p><button class="btn alt" data-a="about">${esc(T('about'))}</button>`;
  }
};
const okPhoto = p => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.photo || '');
const ava = (p, big) => `<span class="ava ${big ? 'big' : ''}" style="--k:${col(p)}${okPhoto(p) ? `;background-image:url(${p.photo})` : ''}">${okPhoto(p) ? '' : SPECIES[p.species] || SPECIES.other}</span>`;
function age(p) {
  if (!p.birth) return '';
  const a = day(p.birth), b = new Date(); let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--;
  if (m < 1) return T('dd', { n: Math.max(0, Math.round((day(ymd()) - a) / 864e5)) });
  const y = Math.floor(m / 12), f = T('y'), r = [];
  if (y) r.push((f[new Intl.PluralRules(loc()).select(y)] || f.other).replace('{n}', y));
  if (m % 12 && y < 3) r.push(T('mo', { n: m % 12 }));
  return r.join(' ');
}
const wsort = p => [...(p.weights || [])].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
const about = p => [p.breed || T('species')[p.species], age(p), wsort(p)[0] && kg(wsort(p)[0].kg) + ' ' + (S.lang === 'en' ? 'kg' : 'кг')].filter(Boolean).join(', ');
function rule(t) {
  const wd = i => fd(new Date(2024, 0, i), { weekday: 'short' });
  if (t.type === 'med') return medRule(t);
  if (t.mode === 'days') return (t.days && t.days.length && t.days.length < 7 ? [...t.days].sort().map(wd).join(', ') : T('everyDay')) + ', ' + t.times.join(', ');
  if (t.mode === 'every') return `${T('every')} ${t.n} ${T('u_' + t.unit)}, ${T('next', { d: fk(t.start + 'T' + t.times[0]) })}`;
  return fdY(t.start) + ', ' + t.times[0];
}
const taskList = l => '<ul class="list">' + l.map(t => `<li><span class="emo">${TYPES[t.type] || TYPES.other}</span><button class="g" data-a="editTask" data-id="${esc(t.id)}"><b>${esc(nameOf(t))}</b><span>${esc(rule(t))}${t.ended ? ', ' + esc(T('ended')) : t.off ? ', ' + esc(T('off')) : ''}</span></button></li>`).join('') + '</ul>';
const logRow = (l, u) => `<li><span class="emo">${TYPES[l.type] || TYPES.other}</span><div class="g"><b>${esc(nameOf(l))}</b><span>${esc([u && (pet(l.pet) || {}).name, fk(ymd(l.at) + 'T' + new Date(l.at).toTimeString().slice(0, 5)), l.st === 'skip' && T('skipped')].filter(Boolean).join(', '))}</span></div>${u ? `<button class="link" data-a="undo" data-id="${esc(l.id)}">${esc(T('undo'))}</button>` : ''}</li>`;

function render() {
  document.documentElement.lang = S.lang;
  $('#main').innerHTML = V[tab]();
  $('#nav').innerHTML = ['today', 'calendar', 'pets', 'reminders'].map(k => `<button data-a="tab" data-id="${k}"${k === tab ? ' aria-current="page"' : ''}>${svg(k)}${esc(T(k))}</button>`).join('');
}

const opt = k => `${esc(T(k))} <span class="mute small">${esc(T('optional'))}</span>`;
const chips = (o, v, a) => Object.keys(o).map(k => `<button class="chip" data-a="set" data-f="${a}" data-v="${k}" aria-pressed="${v === k}">${o[k]}</button>`).join('');
let F; // черновик формы
function grab() { document.querySelectorAll('#sheet [data-f]').forEach(e => { if (e.matches('input,textarea,select')) { if (e.dataset.i !== undefined) F[e.dataset.f][e.dataset.i] = e.value; else F[e.dataset.f] = e.type === 'checkbox' ? e.checked : e.value; } }); }


function badDates() {
  for (const e of document.querySelectorAll('#sheet input[type=date],#sheet input[type=time]')) {
    if (e.validity.badInput) return e.type === 'date' ? 'e_date' : 'e_time';
    if (e.type === 'date' && e.value && !(isD(e.value) && e.value >= (e.dataset.f === 'birth' ? '1900' : '1980') && e.value < '2101')) return 'e_year';
  }
  return '';
}
function fail(k) { const e = $('#sheet .err'); e.textContent = T(k); e.scrollIntoView({ block: 'center' }); }

function petForm(id) {
  const p = id && pet(id), parent = id ? sheet : null;
  F = p ? { ...p } : { name: '', species: 'dog', breed: '', birth: '', color: S.pets.length % 6, weight: '' };
  openSheet({ kind: 'pet', id, parent, title: () => T(id ? 'editPet' : 'newPet'), view: () => {
    const sp = {}; for (const k in SPECIES) sp[k] = SPECIES[k] + ' ' + esc(T('species')[k]);
    return `<div class="head">${ava(F, 1)}<div style="flex:1"><button class="btn alt" data-a="pickPhoto">${esc(T('photo'))}</button>${F.photo ? `<button class="btn bad" data-a="set" data-f="photo" data-v="">${esc(T('noPhoto'))}</button>` : ''}<input type="file" accept="image/*" id="ph" data-c="photo" hidden></div></div>
    <div class="f"><label for="n">${esc(T('name'))}</label><input id="n" data-f="name" maxlength="40" value="${esc(F.name)}" autocomplete="off"></div>
    <fieldset class="f"><legend>${esc(T('kind'))}</legend><div class="chips">${chips(sp, F.species, 'species')}</div></fieldset>
    <div class="f"><label for="b">${opt('breed')}</label><input id="b" data-f="breed" maxlength="60" value="${esc(F.breed)}" autocomplete="off"><div id="hints" role="group" aria-label="${esc(T('breed'))}"></div></div>
    <div class="f"><label for="bd">${opt('birth')}</label><input id="bd" type="date" data-f="birth" max="${ymd()}" value="${esc(F.birth)}"></div>
    ${id ? '' : `<div class="f"><label for="w">${opt('weight')}</label><input id="w" data-f="weight" inputmode="decimal" value="${esc(F.weight)}"></div>`}
    <fieldset class="f"><legend>${esc(T('color'))}</legend><div class="chips">${[0, 1, 2, 3, 4, 5].map(i => `<button class="sw" style="--k:var(--c${i})" data-a="set" data-f="color" data-v="${i}" aria-label="${esc(T('color'))} ${i + 1}" aria-pressed="${+F.color === i}"></button>`).join('')}</div></fieldset>
    <p class="err" role="alert"></p><button class="btn" data-a="savePet">${esc(T('save'))}</button>${id ? `<button class="btn bad" data-a="delPet">${esc(T('del'))}</button>` : ''}`;
  } });
}
const num = s => { s = String(s).trim().replace(',', '.'); const n = /^\d+(\.\d+)?$/.test(s) ? +s : NaN; return n > 0 && n <= 2000 ? Math.round(n * 1000) / 1000 : NaN; };
function savePet() {
  grab(); const id = sheet.id, name = F.name.trim(), bd = badDates(); if (bd) return fail(bd);
  if (!name) return fail('e_name');
  if (F.birth && F.birth > ymd()) return fail('e_future');
  if (!id && F.weight.trim() && isNaN(num(F.weight))) return fail('e_weight');
  const d = { name, species: F.species, breed: (F.breed || '').trim(), birth: F.birth || '', color: +F.color, photo: F.photo || '' };
  heavy(F.species, id || !F.weight.trim() ? 0 : num(F.weight), () => { if (commit(s => { if (id) Object.assign(s.pets.find(p => p.id === id) || {}, d); else s.pets.push({ id: uid(), ...d, weights: F.weight.trim() ? [{ id: uid(), d: ymd(), kg: num(F.weight) }] : [] }); })) closeSheet(true); });
}

const DEF = { walk: ['days', ['08:00', '19:00']], feed: ['days', ['08:00', '18:00']], litter: ['days', ['20:00']], teeth: ['days', ['21:00']], haircut: ['every', 8, 'w'], nails: ['every', 4, 'w'], bath: ['every', 2, 'm'], brush: ['every', 3, 'd'], ears: ['every', 2, 'w'], parasite: ['every', 1, 'm'], other: ['once'] };
function preset(k) {
  const d = DEF[k]; F.type = k; F.mode = d[0]; F.times = d[0] === 'days' ? [...d[1]] : ['10:00'];
  if (d[0] === 'every') { F.n = d[1]; F.unit = d[2]; }
}
function taskForm(id, petId, over) {
  const t = id && S.tasks.find(x => x.id === id), parent = sheet && sheet.live ? sheet : null;
  if (t) F = { ...JSON.parse(JSON.stringify(t)), was: t.start, on: !t.off, days: t.days && t.days.length ? [...t.days] : [1, 2, 3, 4, 5, 6, 7], pets: [t.pet], n: t.n || 1, unit: t.unit || 'w' };
  else { F = { title: '', note: '', days: [1, 2, 3, 4, 5, 6, 7], n: 1, unit: 'w', start: ymd(), on: true, pets: petId ? [petId] : S.pets.length === 1 ? [S.pets[0].id] : [] }; preset('walk'); if (over) { preset(over.type); Object.assign(F, over); } }
  openSheet({ kind: 'task', id, parent, title: () => T(id ? 'editTask' : 'newTask'), view: () => {
    const ty = {}; for (const k in DEF) ty[k] = TYPES[k] + ' ' + esc(T('types')[k]);
    const times = F.mode === 'days' ? F.times : F.times.slice(0, 1);
    const date = `<div class="f"><label for="st">${esc(T(F.mode === 'every' ? 'first' : 'date'))}</label><input id="st" type="date" data-f="start" value="${esc(F.start)}"></div>`;
    return `<fieldset class="f"><legend>${esc(T('whom'))}</legend><div class="chips">${S.pets.map(p => `<button class="chip" data-a="togPet" data-v="${esc(p.id)}" aria-pressed="${F.pets.includes(p.id)}">${esc(p.name)}</button>`).join('')}</div></fieldset>
    <fieldset class="f"><legend>${esc(T('what'))}</legend><div class="chips">${chips(ty, F.type, 'type')}</div></fieldset>
    <div class="f"><label for="tt">${opt('title')}</label><input id="tt" data-f="title" maxlength="60" value="${esc(F.title)}" autocomplete="off"></div>
    <fieldset class="f"><legend>${esc(T('repeat'))}</legend><div class="seg">${chips({ days: esc(T('m_days')), every: esc(T('m_every')), once: esc(T('m_once')) }, F.mode, 'mode')}</div></fieldset>
    ${F.mode === 'days' ? `<div class="f wd">${[1, 2, 3, 4, 5, 6, 7].map(i => `<button class="chip" data-a="togDay" data-v="${i}" aria-pressed="${F.days.includes(i)}">${esc(fd(new Date(2024, 0, i), { weekday: 'short' }))}</button>`).join('')}</div>` : ''}
    ${F.mode === 'every' ? `<div class="f"><label for="ev">${esc(T('every'))}</label><div class="row"><input id="ev" data-f="n" inputmode="numeric" value="${esc(F.n)}"><select data-f="unit" aria-label="${esc(T('repeat'))}">${['d', 'w', 'm'].map(u => `<option value="${u}"${u === F.unit ? ' selected' : ''}>${esc(T('u_' + u))}</option>`).join('')}</select></div><p class="mute small" style="margin:8px 0 0">${esc(T(F.type === 'parasite' ? 'parasiteHint' : 'everyHint'))}</p></div>` : ''}
    ${F.mode === 'days' ? '' : date}
    <fieldset class="f"><legend>${esc(T('time'))}</legend>${times.map((x, i) => `<div class="row"><input type="time" data-f="times" data-i="${i}" value="${esc(x)}" aria-label="${esc(T('time'))}">${times.length > 1 ? `<button class="ico mute" data-a="delTime" data-v="${i}" aria-label="${esc(T('del'))}">${svg('x')}</button>` : ''}</div>`).join('')}${F.mode === 'days' && times.length < 8 ? `<button class="link" data-a="addTime">${esc(T('addTime'))}</button>` : ''}</fieldset>
    <div class="f"><label for="nt">${opt('note')}</label><textarea id="nt" data-f="note" maxlength="500">${esc(F.note)}</textarea></div>
    ${id ? `<label class="tog f">${esc(T('active'))}<input type="checkbox" data-f="on"${F.on ? ' checked' : ''}></label>` : ''}
    <p class="err" role="alert"></p><button class="btn" data-a="saveTask">${esc(T('save'))}</button>${id ? `<button class="btn bad" data-a="delTask">${esc(T('del'))}</button>` : ''}`;
  } });
}
function saveTask() {
  grab(); const id = sheet.id, m = F.mode, bd = badDates(); if (bd) return fail(bd);
  if (!F.pets.length) return fail('e_pet');
  const times = [...new Set((m === 'days' ? F.times : F.times.slice(0, 1)).filter(Boolean))].sort();
  if (!times.length) return fail('e_time');
  if (m === 'days' && !F.days.length) return fail('e_day');
  if (m !== 'days' && !F.start) return fail('e_date');
  if (m === 'every' && !(/^\d+$/.test(F.n) && +F.n >= 1 && +F.n <= { d: 3650, w: 520, m: 120 }[F.unit])) return fail('e_n');
  const d = { type: F.type, title: F.title.trim(), note: F.note.trim(), mode: m, times, days: m === 'days' && F.days.length < 7 ? [...F.days].sort() : [], start: m === 'days' ? ymd() : F.start, n: +F.n || 1, unit: F.unit, off: !F.on };
  const ok = commit(s => {
    if (!id) { for (const p of F.pets) s.tasks.push({ id: uid(), pet: p, ...d, since: Date.now() }); return; }
    const t = s.tasks.find(x => x.id === id); if (!t) return;
    if (m === t.mode && F.start === F.was) d.start = t.start;
    const sig = x => JSON.stringify([x.mode, x.times, x.days || [], x.mode === 'days' ? 0 : x.start, !!x.off]);
    if (sig(t) !== sig(d)) { d.since = Date.now(); delete t.snooze; t.ended = false; } else d.start = t.start;
    Object.assign(t, d, { pet: F.pets[0] });
  });
  if (ok) { if (id) N.cancel(id); closeSheet(true); if (!JSON.parse(N.status()).notif) N.askNotif(false); }
}
function mark(id, key, st) {
  const e = commit(s => complete(s, id, key, st, Date.now()) || true); if (!e) return;
  N.cancel(id); render();
  const h = e.id && st === 'done' && e.type === 'vaccine' && S.health.find(h => (S.tasks.find(t => t.id === id) || {}).ref === h.id && h.next === key.slice(0, 10));
  if (h) return vacForm(null, h.pet, h);
  if (e.id) toast(nameOf(e) + ': ' + T(st === 'skip' ? 'skipped' : 'done').toLowerCase(), T('undo'), () => { commit(s => { undo(s, e.id); }); render(); });
}
function weightForm(id) {
  F = { w: '', wd: ymd() };
  openSheet({ kind: 'w', id, parent: sheet, title: () => T('addWeight'), view: () => `<div class="f"><label for="w">${esc(T('weight'))}</label><input id="w" data-f="w" inputmode="decimal" value="${esc(F.w)}"></div><div class="f"><label for="wd">${esc(T('date'))}</label><input id="wd" type="date" data-f="wd" max="${ymd()}" value="${esc(F.wd)}"></div><p class="err" role="alert"></p><button class="btn" data-a="saveW">${esc(T('save'))}</button>` });
}
const isD = x => /^\d{4}-\d\d-\d\d$/.test(x);
const HEAVY = { cat: 15, dog: 100, rabbit: 12, rodent: 8, bird: 20 };
const heavy = (sp, w, fn) => w > (HEAVY[sp] || 1e9) ? confirmBox(T('heavy', { w: kg(w) }), T('heavyYes'), fn) : fn();
async function shrink(file) {
  const u = URL.createObjectURL(file), im = new Image();
  try { im.src = u; await im.decode(); const k = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 400; c.getContext('2d').drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, 400, 400); return c.toDataURL('image/jpeg', .82); } finally { URL.revokeObjectURL(u); }
}
function validBackup(b) {
  const D = { test: isD }, H = /^\d\d:\d\d$/, str = x => typeof x === 'string';
  return b && Array.isArray(b.pets) && Array.isArray(b.tasks) && Array.isArray(b.log) &&
    b.pets.every(p => p && str(p.id) && str(p.name) && (!p.birth || D.test(p.birth)) && (!p.weights || Array.isArray(p.weights) && p.weights.every(w => w && D.test(w.d) && w.kg > 0))) &&
    b.tasks.every(t => t && str(t.id) && ['days', 'every', 'once'].includes(t.mode) && D.test(t.start) && Array.isArray(t.times) && t.times.length && t.times.every(x => H.test(x)) && (!t.days || Array.isArray(t.days))) &&
    b.tasks.every(t => !t.until || isD(t.until)) &&
    (!b.health || Array.isArray(b.health) && b.health.every(h => h && str(h.id) && str(h.pet) && str(h.name || h.d || '') && ['vac', 'visit', 'prob'].includes(h.kind) && ['d', 'next', 'end'].every(k => !h[k] || isD(h[k])) && (!h.diary || Array.isArray(h.diary) && h.diary.every(x => x && isD(x.d))))) &&
    (!b.foods || Array.isArray(b.foods) && b.foods.every(f => f && str(f.id) && str(f.name) && (!f.table || Array.isArray(f.table)))) &&
    b.log.every(l => l && str(l.id) && str(l.key) && l.at > 0);
}

const A = {
  tab: e => { tab = e.id; render(); scrollTo(0, 0); }, close: () => closeSheet(),
  dlg: e => { const f = dlg[e.i][1]; closeDlg(); if (f) f(); },
  newPet: () => petForm(), pet: e => petSheet(e.id), editPet: e => petForm(e.id), savePet,
  delPet: () => { const id = sheet.id; confirmBox(T('delPet', { n: pet(id).name }), T('del'), () => {
    const ts = S.tasks.filter(t => t.pet === id);
    if (commit(s => { s.pets = s.pets.filter(p => p.id !== id); s.tasks = s.tasks.filter(t => t.pet !== id); s.log = s.log.filter(l => l.pet !== id); s.health = s.health.filter(h => h.pet !== id); })) { ts.forEach(t => N.cancel(t.id)); sheet = null; dirty = false; drawSheet(); render(); }
  }); },
  addW: e => weightForm(e.id), saveW: () => {
    grab(); const id = sheet.id, k = num(F.w), bd = badDates(); if (bd) return fail(bd);
    if (isNaN(k)) return fail('e_weight'); if (!F.wd) return fail('e_date'); if (F.wd > ymd()) return fail('e_future');
    heavy(pet(id).species, k, () => { if (commit(s => { const p = s.pets.find(x => x.id === id); p.weights = (p.weights || []).filter(w => w.d !== F.wd); p.weights.push({ id: uid(), d: F.wd, kg: k }); })) closeSheet(true); });
  },
  delW: e => confirmBox(T('delWeight'), T('del'), () => { commit(s => { const p = s.pets.find(x => x.id === e.id); p.weights = p.weights.filter(w => w.id !== e.k); }); drawSheet(); }),
  newTask: e => taskForm(null, e.id), editTask: e => editAny(e.id), saveTask,
  delTask: () => { const id = sheet.id; confirmBox(T('delTask'), T('del'), () => { if (commit(s => { s.tasks = s.tasks.filter(t => t.id !== id); })) { N.cancel(id); closeSheet(true); } }); },
  set: e => { grab(); if (e.f === 'type' && !sheet.id) preset(e.v); else F[e.f] = e.v; dirty = true; drawSheet(); },
  togPet: e => { grab(); if (sheet.id) F.pets = [e.v]; else F.pets = F.pets.includes(e.v) ? F.pets.filter(x => x !== e.v) : [...F.pets, e.v]; dirty = true; drawSheet(); },
  togDay: e => { grab(); const v = +e.v; F.days = F.days.includes(v) ? F.days.filter(x => x !== v) : [...F.days, v]; dirty = true; drawSheet(); },
  addTime: () => { grab(); F.times.push('12:00'); dirty = true; drawSheet(); }, delTime: e => { grab(); F.times.splice(+e.v, 1); dirty = true; drawSheet(); },
  pickPhoto: () => $('#ph').click(),
  done: e => mark(e.id, e.k, 'done'),
  act: e => { const t = S.tasks.find(x => x.id === e.id), p = pet(t.pet);
    ask(nameOf(t), [p && p.name, fk(e.k), t.dose, t.note].filter(Boolean).join(', '), [[T('done'), () => mark(e.id, e.k, 'done')], ...(!N.web && e.k <= ymd() + 'T99' ? [[T('snooze'), () => { commit(s => { s.tasks.find(x => x.id === e.id).snooze = { key: e.k, until: Date.now() + 18e5 }; }); N.cancel(e.id); render(); }, 'alt']] : []), [T('skip'), () => mark(e.id, e.k, 'skip'), 'alt'], [T('edit'), () => editAny(e.id), 'alt'], [T('close'), null, 'bad']]); },
  undo: e => { commit(s => { undo(s, e.id); }); render(); },
  allow: () => { N.askNotif(!!A.asked); A.asked = 1; }, battery: () => N.battery(), test: () => { N.test(); toast(T('testSet')); },
  export: () => { commit(() => {}); N.export('pets-' + ymd() + '.json'); }, import: () => $('#imp').click()
};
let layerAt = -1e9; const GUARD = window.__test ? 0 : 300;
const layer = () => { layerAt = performance.now(); };
document.addEventListener('click', ev => { if (performance.now() - layerAt < GUARD) return; if (ev.target.id === 'dlg') return closeDlg(); const b = ev.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset); });
// Подсказки обновляются без перерисовки формы, чтобы не пропадали клавиатура и курсор
function drawHints(e) {
  const box = $('#hints'); if (!box) return;
  const l = breedHints(F.species, e.value, S.lang).filter(x => x !== e.value);
  box.innerHTML = l.map(x => `<button class="hintb" data-a="breed" data-v="${esc(x)}">${esc(x)}</button>`).join('');
  if (l.length && box.getBoundingClientRect().bottom > innerHeight) e.scrollIntoView({ block: 'start' });
}
A.breed = e => { const i = $('#b'), v = e.v; i.value = F.breed = v; dirty = true; $('#hints').innerHTML = ''; };
document.addEventListener('input', ev => { if (ev.target.id === 'b' && sheet && sheet.kind === 'pet') drawHints(ev.target); if (sheet && !sheet.live && ev.target.dataset.f) dirty = true; });
document.addEventListener('change', async ev => {
  const e = ev.target, c = e.dataset.c; if (!['lang', 'photo', 'import'].includes(c)) return;
  if (c === 'lang') { S.lang = e.value; commit(relabel); render(); return; }
  const f = e.files && e.files[0]; e.value = f ? '' : e.value; if (!f) return;
  if (c === 'photo') { try { const u = await shrink(f); if (!sheet || sheet.kind !== 'pet') return; grab(); F.photo = u; dirty = true; drawSheet(); } catch (x) { toast(T('e_photo')); } }
  if (c === 'import') { let b; try { b = JSON.parse(await f.text()); if (!validBackup(b)) throw 0; } catch (x) { return toast(T('e_file')); }
    confirmBox(T('impAsk', { n: b.pets.length }), T('impYes'), () => { const old = S.tasks; if (commit(s => { s.pets = b.pets; s.tasks = b.tasks; s.log = b.log; s.health = b.health || []; s.foods = b.foods || []; })) { old.forEach(t => N.cancel(t.id)); render(); toast(T('impOk')); } }); }
});
