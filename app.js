'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const COLORS = ['#c8202f', '#1d5fc4', '#b95000', '#1e7a3c', '#7a3fb5', '#3a3f47', '#0b7682', '#bd2c7a'];
// Acht Plätze im Uhrzeigersinn, von links oben an. Seite: 0 unten, 1 links, 2 oben, 3 rechts.
const SLOTS = [
  { side: 2, x: 37, y: 12, off: -1 }, { side: 2, x: 63, y: 12, off: 1 },
  { side: 3, x: 88, y: 37, off: -1 }, { side: 3, x: 88, y: 63, off: 1 },
  { side: 0, x: 63, y: 88, off: 1 }, { side: 0, x: 37, y: 88, off: -1 },
  { side: 1, x: 12, y: 63, off: 1 }, { side: 1, x: 12, y: 37, off: -1 }];
const DEFAULT_SEATS = { 2: [5, 1], 3: [5, 0, 2], 4: [5, 7, 1, 3], 5: [5, 7, 0, 1, 3], 6: [5, 7, 0, 1, 3, 4], 7: [5, 6, 7, 0, 1, 3, 4], 8: [5, 6, 7, 0, 1, 2, 3, 4] };
const LIMITS = { time: [5, 3600, 5], jokers: [0, 20, 1], bonus: [5, 600, 5], rounds: [0, 30, 1] };
const HANDOVER = 900;   // ms: kurze Übergabe, die Uhr steht und doppeltes Tippen zählt nicht

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('rummi-' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('rummi-' + k) : localStorage.setItem('rummi-' + k, JSON.stringify(v)); } catch { } }
};
const APP_VERSION = 11; // immer gleich der Nummer in sw.js
$('#version').textContent = 'Version ' + APP_VERSION;
const cfg = Object.assign({ count: 4, who: Array(8).fill(null), seats: null, time: 60, jokers: 3, bonus: 30, mode: 'normal', flat: 1, sound: 1, rounds: 0, starter: 'free', games: [] }, store.get('cfg'));
if (!cfg.seats) cfg.seats = DEFAULT_SEATS[cfg.count].slice();
const saveCfg = () => store.set('cfg', cfg);
/* Angelegte Spieler: { id, name, time?, gone? }, Fotos liegen einzeln. cfg.who[Platz] = id oder null (Gast ohne Namen).
   Im Spiel zählt die Platznummer 0 bis 7, in der Punktetabelle die Person. */
let people = store.get('people');
if (!people) { // Übernahme aus der Zeit vor der Spielerliste
  people = [];
  const names = cfg.names || [], ids = COLORS.map((_, i) => {
    const pic = store.get('photo' + i), name = (names[i] || '').trim(); if (!name && !pic) return null;
    const p = { id: 'p' + i, name: name || 'Spieler ' + (i + 1) }; if (cfg.times && cfg.times[i] != null) p.time = cfg.times[i];
    people.push(p); store.set('face-' + p.id, pic); return p.id;
  });
  const id = i => ids[i] || 'g' + i;
  cfg.who = ids.map((p, i) => i < cfg.count ? p : null);
  cfg.games = cfg.games.map(g => ({ w: g.w == null ? null : id(g.w), pts: Object.fromEntries(Object.entries(g.pts).map(([i, v]) => [id(+i), v])) }));
  store.set('people', people); saveCfg();
  COLORS.forEach((_, i) => store.set('photo' + i, null)); delete cfg.names; delete cfg.times;
}
const savePeople = () => store.set('people', people);
const photos = Object.fromEntries(people.map(p => [p.id, store.get('face-' + p.id)]));
const byId = id => people.find(p => p.id === id);
const keyOf = i => cfg.who[i] || 'g' + i;                       // Platz -> Person
const nameFor = id => byId(id)?.name || 'Spieler ' + (+id.slice(1) + 1);
const faceFor = id => photos[id] ? `<img class="face" data-who="${id}" src="${photos[id]}" alt="">` : '';
const colorFor = id => { const i = COLORS.findIndex((_, i) => i < cfg.count && keyOf(i) === id); return i < 0 ? '#55514a' : COLORS[i]; };
const face = i => faceFor(keyOf(i));
const nameOf = i => nameFor(keyOf(i));
const guestTimes = Array(8).fill(null);                         // eigene Zeit für Gäste, nur für heute
const ownTime = i => (byId(cfg.who[i]) ? byId(cfg.who[i]).time : guestTimes[i]) ?? null;
const setTime = (i, v) => { const p = byId(cfg.who[i]); if (p) { v == null ? delete p.time : p.time = v; savePeople(); } else guestTimes[i] = v; };
const timeOf = i => ownTime(i) ?? cfg.time;
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const tally = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const esc = s => s.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const use = id => `<svg><use href="#i-${id}"/></svg>`;
const paint = c => { document.body.style.setProperty('--table', c); $('meta[name=theme-color]').content = c; };

/* ---------- Ton ---------- */
let audio;
function wakeAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch { }
}
addEventListener('pointerup', wakeAudio, true);
function tone(freq, at = 0, len = .15, vol = .25, type = 'triangle') {
  if (!cfg.sound || !audio || audio.state !== 'running') return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + .02);
}
const play = {
  next() { tone(523, 0, .18); tone(784, .11, .28); },
  joker() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .07, .22, .25, 'square')); },
  up() { tone(196, 0, .7, .45, 'sawtooth'); tone(147, .22, .9, .45, 'sawtooth'); },
  tick(s) { tone(s <= 3 ? 1175 : 880, 0, s <= 3 ? .16 : .07, s <= 3 ? .35 : .2); },
  draw() { tone(700, 0, .05); },
  // Gesamtsieg: Fanfare, dazu leises Klatschen und Jubeln
  grand() {
    [[392, 0], [523, .16], [659, .32], [784, .48], [659, .72], [784, .88]].forEach(([f, at]) => { tone(f, at, .26, .26); tone(f / 2, at, .26, .12); });
    [523, 659, 784, 1047].forEach(f => tone(f, 1.08, 1.5, .15)); crowd(.7);
  },
  win() { [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * .14, .3, .3)); }
};

let cheering = null;
function hush() { // Klatschen ausblenden, sobald der Siegerbildschirm verlassen wird
  if (!cheering) return; const { out, nodes } = cheering, t = audio.currentTime; cheering = null;
  out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, .12); nodes.forEach(n => { try { n.stop(t + .8); } catch { } });
}
function crowd(at) { // alles berechnet, keine Tondatei nötig
  if (!cfg.sound || !audio || audio.state !== 'running') return;
  hush();
  const sr = audio.sampleRate, len = 5, t = audio.currentTime + at, out = audio.createGain(), nodes = [];
  const swell = s => Math.min(1, s / .5) * Math.min(1, Math.max(0, (len - s) / 2.4)); // schnell an, langsam aus
  const claps = audio.createBuffer(1, sr * len, sr), d = claps.getChannelData(0), hiss = audio.createBuffer(1, sr * len, sr), h = hiss.getChannelData(0);
  for (let k = 0; k < 420; k++) {
    const s = Math.random() * (len - .1), from = Math.floor(s * sr), v = (.25 + Math.random() * .75) * swell(s), fade = sr * (.004 + Math.random() * .007);
    for (let i = 0; i < sr * .05; i++) d[from + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / fade);
  }
  for (let i = 0; i < h.length; i++) h[i] = (Math.random() * 2 - 1) * swell(i / sr);
  const layer = (buf, freq, q, vol) => {
    const n = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    n.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    n.connect(f).connect(g).connect(out); n.start(t); nodes.push(n);
  };
  layer(claps, 1500, .6, .3); layer(hiss, 900, 1.4, .05);
  const mouth = audio.createBiquadFilter(); mouth.type = 'bandpass'; mouth.frequency.value = 850; mouth.Q.value = 1.6; mouth.connect(out);
  for (let k = 0; k < 9; k++) { // Stimmen: „Juhu“, jede etwas anders
    const o = audio.createOscillator(), g = audio.createGain(), s = t + .1 + Math.random() * 1.3, f = 230 + Math.random() * 230, l = .7 + Math.random() * .6;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, s); o.frequency.linearRampToValueAtTime(f * 1.45, s + l * .4); o.frequency.linearRampToValueAtTime(f * 1.15, s + l);
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.035, s + .12); g.gain.linearRampToValueAtTime(0, s + l);
    o.connect(g).connect(mouth); o.start(s); o.stop(s + l + .05); nodes.push(o);
  }
  out.connect(audio.destination); cheering = { out, nodes };
}

/* ---------- Bildschirm anlassen ---------- */
let lock;
async function keepAwake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch { } }
function letSleep() { try { lock && lock.release(); } catch { } lock = null; }

/* ---------- Einstellen ---------- */
let step = 0, picked = null;
const inGame = () => $('#setup').classList.contains('ingame');
function showStep(n) {
  step = n; picked = null;
  $$('#setup section').forEach(s => s.hidden = +s.dataset.page !== n);
  $$('#steps button').forEach(b => +b.dataset.step === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  $('#back').hidden = n === 0 || inGame();
  $('#next').textContent = inGame() ? 'Zurück zum Spiel' : n === 2 ? 'Los geht’s' : 'Weiter';
  if (n === 1) drawTable();
  refresh();
  scrollTo(0, 0);
}
$$('#steps button').forEach(b => b.onclick = () => showStep(+b.dataset.step));
$('#back').onclick = () => showStep(step - 1);
$('#next').onclick = () => inGame() ? leaveSettings() : step < 2 ? showStep(step + 1) : newGame();

$('#count').innerHTML = [2, 3, 4, 5, 6, 7, 8].map(n => `<button data-v="${n}">${n}</button>`).join('');
$('#presets').innerHTML = [30, 60, 90, 120].map(n => `<button data-v="${n}">${clock(n)}</button>`).join('');
const add = id => { const i = cfg.who.findIndex((w, i) => i < cfg.count && !w); if (i < 0) return false; cfg.who[i] = id; saveCfg(); return true; };
let full = false; // Hinweis: alle Plätze sind schon vergeben
function toggle(id) {
  const i = cfg.who.indexOf(id); full = false;
  if (i >= 0) { cfg.who[i] = null; saveCfg(); } else full = !add(id);
  refresh();
}
function drawPeople() {
  const n = cfg.who.slice(0, cfg.count).filter(Boolean).length, free = cfg.count - n;
  $('#whoHint').textContent = full ? `Schon ${cfg.count} dabei. Nimm erst jemanden heraus oder wähle oben mehr Spieler.`
    : !free ? `Alle ${cfg.count} sind dabei.` : `Noch ${free} ${free === 1 ? 'Platz' : 'Plätze'} frei. Tippe unten auf einen Namen.`;
  $('#whoHint').classList.toggle('alert', full);
  $('#slots').innerHTML = Array.from({ length: cfg.count }, (_, i) => cfg.who[i]
    ? `<button data-i="${i}" style="--c:${COLORS[i]}" aria-label="${esc(nameOf(i))} herausnehmen">${face(i)}<span>${esc(nameOf(i))}</span><i>×</i></button>`
    : `<div>${nameOf(i)}</div>`).join('');
  $$('#slots button').forEach(b => b.onclick = () => toggle(cfg.who[+b.dataset.i]));
  const all = people.filter(p => !p.gone).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  $('#roster').innerHTML = all.map(p => `<div class="${cfg.who.includes(p.id) ? 'in' : ''}" style="--c:${colorFor(p.id)}"><button class="choose" data-id="${p.id}" aria-pressed="${cfg.who.includes(p.id)}">${avatar(p.id)}<span>${esc(p.name)}</span></button><button class="edit" data-id="${p.id}" aria-label="${esc(p.name)} ändern">${use('pencil')}</button></div>`).join('')
    + '<button id="newPerson">+ Neuer Spieler</button>';
  $$('#roster .choose').forEach(b => b.onclick = () => toggle(b.dataset.id));
  $$('#roster .edit').forEach(b => b.onclick = () => editPerson(byId(b.dataset.id)));
  $('#newPerson').onclick = () => editPerson(null);
}
function editPerson(p) {
  let pic = p ? photos[p.id] : null;
  panel(`<h2>${p ? 'Spieler ändern' : 'Neuer Spieler'}</h2><button id="portrait" aria-label="Foto aufnehmen"></button>
    <input id="personName" maxlength="14" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="words" enterkeyhint="done" placeholder="Name" aria-label="Name"><p id="personHint"></p>${p ? record(p.id) : ''}
    <button class="tile gold big" data-a="save">Speichern</button>
    <div class="grid">${p ? '<button class="soft" data-a="del">Spieler löschen</button>' : '<button class="soft" data-a="more">Speichern und noch einen anlegen</button>'}<button class="soft" data-a="nopic">Foto löschen</button><button class="soft" data-a="back">Abbrechen</button></div>`, {
    '[data-a=save]': () => save() && done(), '[data-a=more]': () => save() && editPerson(null), '[data-a=back]': () => done(),
    '[data-a=nopic]': () => { pic = null; show(); }, '#portrait': () => takeFace(d => { pic = d; show(); }),
    '[data-a=del]': b => sure(b, () => {
      p.gone = 1; photos[p.id] = null; store.set('face-' + p.id, null); cfg.who = cfg.who.map(w => w === p.id ? null : w);
      tidy(); savePeople(); saveCfg(); done();
    })
  });
  $('#panel').classList.add('top');
  const field = $('#personName'); field.value = p ? p.name : ''; if (!p) field.focus();
  field.onkeydown = e => { if (e.key === 'Enter') save() && done(); };
  const show = () => { if (!$('#portrait')) return; $('#portrait').innerHTML = pic ? `<img class="face" src="${pic}" alt="">` : `${use('camera')}<span>Foto</span>`; $('[data-a=nopic]').hidden = !pic; };
  const done = () => { full = false; closePanel(); refresh(); return true; };
  const save = () => {
    const name = field.value.trim(), hint = t => { $('#personHint').textContent = t; field.focus(); return false; };
    if (!name) return hint('Bitte gib einen Namen ein.');
    if (people.some(q => q !== p && !q.gone && q.name.toLowerCase() === name.toLowerCase())) return hint('Diesen Namen gibt es schon.');
    const q = p || { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) };
    q.name = name; if (!p) people.push(q);
    photos[q.id] = pic; store.set('face-' + q.id, pic); savePeople(); if (!p) add(q.id);
    return true;
  };
  show();
}
// Gelöschte Spieler nur so lange behalten, wie sie noch in der Tabelle stehen
const tidy = () => { people = people.filter(p => !p.gone || cfg.games.some(g => g.w === p.id || p.id in g.pts)); };
function group(sel, key, change) {
  $$(sel + ' button').forEach(b => b.onclick = () => {
    cfg[key] = isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v;
    if (change) change();
    saveCfg(); refresh();
  });
}
group('#count', 'count', () => { cfg.seats = DEFAULT_SEATS[cfg.count].slice(); full = false; cfg.who = cfg.who.filter(Boolean).slice(0, cfg.count); while (cfg.who.length < 8) cfg.who.push(null); });
group('#presets', 'time'); group('#mode', 'mode'); group('#starter', 'starter'); group('#flat', 'flat');
function stepper(el, [min, max, by], get, set, text) { // Tippen = ein Schritt, Halten = schnell
  const [less, more] = el.querySelectorAll('button');
  const show = () => { el.querySelector('output').textContent = text(get()); less.disabled = get() <= min; more.disabled = get() >= max; };
  [less, more].forEach((b, i) => {
    let timer, held = false;
    const change = () => { set(Math.min(max, Math.max(min, get() + (i ? by : -by)))); show(); };
    const stop = () => { clearTimeout(timer); saveCfg(); };
    b.onpointerdown = () => {
      held = false; let n = 0;
      const again = () => { held = true; n++; change(); timer = setTimeout(again, n > 12 ? 50 : 130); };
      timer = setTimeout(again, 450);
    };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
    b.onclick = e => { e.preventDefault(); if (!held) change(); held = false; saveCfg(); };
  });
  show(); return show;
}
const steppers = $$('.stepper').map(el => {
  const k = el.dataset.key;
  return stepper(el, LIMITS[k], () => cfg[k], v => { cfg[k] = v; refresh(); }, k === 'jokers' ? v => v + ' ×' : k === 'rounds' ? v => v || 'offen' : clock);
});
function editTime(p) {
  const text = () => `${ownTime(p) == null ? 'So viel wie alle' : 'Eigene Zeit'}`;
  panel(`<h2>${face(p)}${esc(nameOf(p))}</h2><p>Zeit für jeden Zug</p><div class="stepper" id="own"><button aria-label="Weniger Zeit">−</button><output></output><button aria-label="Mehr Zeit">+</button></div><p id="ownHint"></p>
    <button class="tile gold big" data-a="ok">Fertig</button><button class="soft" data-a="same">Wieder wie alle (${clock(cfg.time)})</button>`, {
    '[data-a=ok]': () => { saveCfg(); closePanel(); refresh(); }, '[data-a=same]': () => { setTime(p, null); closePanel(); refresh(); }
  });
  stepper($('#own'), LIMITS.time, () => timeOf(p), v => { setTime(p, v); $('#ownHint').textContent = text(); }, clock);
  $('#ownHint').textContent = text();
}
function refresh() {
  const mark = (sel, key) => $$(sel + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(cfg[key])));
  mark('#count', 'count'); mark('#presets', 'time'); mark('#mode', 'mode'); mark('#starter', 'starter'); mark('#flat', 'flat');
  drawPeople();
  if (typeof steppers !== 'undefined') steppers.forEach(f => f());
  $('#times').innerHTML = Array.from({ length: cfg.count }, (_, i) => `<button data-p="${i}" class="${ownTime(i) == null ? '' : 'own'}">${face(i)}<span>${esc(nameOf(i))}</span><b>${clock(timeOf(i))}</b></button>`).join('');
  $$('#times button').forEach(b => b.onclick = () => editTime(+b.dataset.p));
  $('#bonusField').hidden = !cfg.jokers;
}

/* ---------- Plätze: ziehen oder zweimal antippen ---------- */
function drawTable() {
  const t = $('#table'), chance = cfg.mode === 'action';
  $('#turns').textContent = chance ? 'Im Action-Modus bestimmt der Zufall, wer dran ist.' : 'Gespielt wird im Uhrzeigersinn.';
  $('#cloth use').setAttribute('href', chance ? '#i-joker' : '#i-clockwise');
  t.querySelectorAll('.slot,.chip').forEach(e => e.remove());
  SLOTS.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = 'slot'; d.style.left = s.x + '%'; d.style.top = s.y + '%';
    d.onpointerup = () => { if (picked != null) { moveTo(picked, i); picked = null; placeChips(); } };
    t.append(d);
  });
  for (let p = 0; p < cfg.count; p++) {
    const b = document.createElement('button');
    b.className = 'chip'; b.innerHTML = `${face(p)}<span>${esc(nameOf(p))}</span>`; b.style.setProperty('--c', COLORS[p]); b.style.setProperty('--n', Math.max(...nameOf(p).split(' ').map(w => w.length)));
    dragChip(b, p); t.append(b);
  }
  placeChips();
}
function placeChips() {
  $$('.chip').forEach((b, p) => {
    const s = SLOTS[cfg.seats[p]];
    b.style.left = s.x + '%'; b.style.top = s.y + '%'; b.style.transform = '';
    b.classList.toggle('sel', picked === p);
  });
}
function moveTo(p, slot) {
  const other = cfg.seats.indexOf(slot);
  if (other >= 0) cfg.seats[other] = cfg.seats[p];
  cfg.seats[p] = slot; saveCfg();
}
function dragChip(b, p) {
  let start = null, moved = false, target = -1;
  const nearest = (x, y) => {
    let best = -1, dist = 1e9;
    $$('.slot').forEach((s, i) => { const r = s.getBoundingClientRect(), d = Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2); if (d < dist) { dist = d; best = i; } });
    return best;
  };
  const mark = i => $$('.slot').forEach((s, k) => s.classList.toggle('over', k === i));
  const end = drop => {
    if (!start) return;
    start = null; b.classList.remove('drag'); mark(-1);
    if (moved) { if (drop && target >= 0) moveTo(p, target); picked = null; placeChips(); }
  };
  b.onpointerdown = e => { if (start) return; start = [e.clientX, e.clientY, e.pointerId]; moved = false; try { b.setPointerCapture(e.pointerId); } catch { } };
  b.onpointermove = e => {
    if (!start || e.pointerId !== start[2]) return;
    const dx = e.clientX - start[0], dy = e.clientY - start[1];
    if (!moved && Math.hypot(dx, dy) < 10) return;
    moved = true; b.classList.add('drag'); b.style.transform = `translate(${dx}px,${dy}px)`;
    mark(target = nearest(e.clientX, e.clientY));
  };
  // Tippen über pointerup: nach dem Ziehen verschluckt der Browser manchmal den nächsten Klick
  b.onpointerup = () => { const tap = start && !moved; end(true); if (tap) pick(); };
  b.onpointercancel = () => end(false);
  b.onclick = e => { if (e.detail === 0) pick(); }; // Tastatur
  const pick = () => {
    if (picked == null) picked = p;
    else { if (picked !== p) moveTo(picked, cfg.seats[p]); picked = null; }
    placeChips();
  };
}

/* ---------- Spiel ---------- */
// G.phase: pick (wer fängt an) | deal (14 Steine ziehen) | raffle (Action: Zufall sucht den Nächsten) | hand (Übergabe) | run | pause
let G = null, last = 0, angle = 0, shown = '', drawing = null;
const past = [];
const now = () => performance.now();

const rulesNow = () => ({ times: COLORS.map((_, i) => timeOf(i)), bonus: cfg.bonus, mode: cfg.mode, jokers: cfg.jokers });
// Wer die nächste Runde anfängt: Gewinner oder Verlierer der letzten Runde, sonst -1 (selbst wählen oder auslosen)
function nextStarter() {
  const g = cfg.games[cfg.games.length - 1]; if (!g || cfg.starter === 'free') return -1;
  const id = cfg.starter === 'winner' ? g.w : Object.keys(g.pts).sort((a, b) => g.pts[b] - g.pts[a])[0];
  return Array.from({ length: cfg.count }, (_, i) => keyOf(i)).indexOf(id);
}
function newGame() {
  document.activeElement && document.activeElement.blur();
  delete cfg.turn; saveCfg(); past.length = 0;
  const order = cfg.seats.slice(0, cfg.count).map((slot, p) => [slot, p]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  G = { order, cur: -1, phase: 'pick', left: 0, total: 0, wait: 0, jokers: Array(8).fill(cfg.jokers), bank: Array(8).fill(0),
    rules: rulesNow(), log: [], next: [] };
  const first = order.indexOf(nextStarter()); if (first >= 0) { G.cur = first; G.phase = 'deal'; }
  openGame();
}
function openGame() {
  $('#setup').hidden = true; $('#game').hidden = false; closePanel();
  angle = 0; keepAwake(); layout(); render(); saveGame();
}
const waiting = () => G.phase === 'pick' || G.phase === 'deal';
const saveGame = () => store.set('game', G && !waiting() ? { ...G, seats: cfg.seats } : null);
const player = () => G.order[G.cur];
const snapshot = () => JSON.stringify({ cur: G.cur, left: G.left, total: G.total, jokers: G.jokers, bank: G.bank, turns: G.log.length });

/* Action-Modus: Der Zufall wählt den Nächsten, aber fair. Wer lange nicht dran war, hat deutlich bessere Chancen.
   Niemand liegt mehr als zwei Züge vorn, niemand wartet länger als zwei Runden, und ab drei Spielern ist keiner zweimal direkt hintereinander dran. */
function chance() {
  if (G.next.length) return G.next.shift(); // nach „Letzten Zug zurück“ bleibt es bei der Auslosung
  const n = G.order.length, turns = Array(n).fill(0), seen = Array(n).fill(-1);
  G.log.forEach((c, i) => { turns[c]++; seen[c] = i; });
  const wait = seen.map(i => G.log.length - i), least = Math.min(...turns), longest = Math.max(...wait);
  if (longest >= 2 * n) return wait.indexOf(longest);
  const luck = wait.map((w, i) => n > 2 && i === G.cur || turns[i] > least + 1 ? 0 : w * w);
  let r = Math.random() * luck.reduce((a, b) => a + b);
  const hit = luck.findIndex(w => (r -= w) < 0);
  return hit < 0 ? wait.indexOf(longest) : hit;
}
// Lichter laufen über die Plätze, werden langsamer und bleiben nach genau ms beim Gewinner stehen
function spin(from, win, ms, done) {
  const n = G.order.length; let hops = Math.round(ms / 120), i = 0;
  while ((from + hops) % n !== win) hops++;
  const pace = Array.from({ length: hops }, (_, k) => 1 + 4 * (k / hops) ** 3), unit = ms / pace.reduce((a, b) => a + b);
  (function hop() {
    $$('.seat').forEach(s => s.classList.toggle('on', +s.dataset.i === (from + i) % n)); play.draw();
    drawing = i < hops ? setTimeout(hop, pace[i++] * unit) : setTimeout(() => { drawing = null; done(); }, i ? 700 : 0);
  })();
}
function beginTurn(cur, raffle) {
  const before = G.cur; G.log.push(cur);
  G.cur = cur; const p = player();
  G.left = G.total = G.rules.times[p] * 1000 + G.bank[p]; G.bank[p] = 0;
  if (!raffle) return handOver();
  G.phase = 'raffle'; render(); saveGame(); spin(before, cur, 1300, handOver);
}
function handOver() { G.phase = 'hand'; G.wait = HANDOVER; last = now(); render(); saveGame(); }
function finishTurn(timeUp) {
  past.push(snapshot()); if (past.length > 30) past.shift();
  if (G.rules.mode === 'sum') G.bank[player()] = timeUp ? 0 : Math.ceil(G.left / 1000) * 1000;
  timeUp ? play.up() : play.next();
  G.rules.mode === 'action' ? beginTurn(chance(), true) : beginTurn((G.cur + 1) % G.order.length);
  if (timeUp) say('Zeit um!');
}
function say(text) { const f = $('#fly'); f.textContent = text; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }

function tick() {
  const t = now(), dt = t - last; last = t;
  if (!G) return;
  if (G.phase === 'hand') { G.wait -= dt; if (G.wait <= 0) { G.phase = 'run'; showTime(); } return; }
  if (G.phase !== 'run') return;
  const before = Math.ceil(G.left / 1000);
  G.left = Math.max(0, G.left - dt);
  const sec = Math.ceil(G.left / 1000);
  if (!sec) return finishTurn(true);
  if (sec !== before) { if (sec <= 10) play.tick(sec); saveGame(); }
  showTime();
}
setInterval(tick, 100);

$('#go').onclick = () => { if (G.phase === 'run') { tick(); if (G.phase === 'run') finishTurn(false); } };
let jokerAt = -1e9;
$('#joker').onclick = () => {
  if (G.phase !== 'run' || !G.jokers[player()] || now() - jokerAt < 700) return;
  tick(); if (G.phase !== 'run') return;
  jokerAt = now(); G.jokers[player()]--;
  G.left += G.rules.bonus * 1000; G.total = Math.max(G.total, G.left);
  play.joker(); say('+' + clock(G.rules.bonus)); render(); saveGame();
  const b = $('#joker'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
};
const deal = first => { G.phase = 'deal'; G.cur = first; play.next(); render(); };
$('#dealt').onclick = () => { if (G.phase === 'deal') { play.next(); beginTurn(G.cur); } };
$('#draw').onclick = () => {
  if (drawing) return;
  const n = G.order.length, win = Math.floor(Math.random() * n);
  $('#draw').disabled = true; spin(0, win, 2000 + 300 * n, () => deal(win));
};

let laid = '';
function layout() {
  if (!G) return;
  const st = $('#stage'), w = st.clientWidth, h = st.clientHeight, u = Math.min(w, h) / 100;
  if (!u) return;
  laid = w + 'x' + h; st.style.setProperty('--u', u + 'px');
  const mid = s => G.order.filter(p => SLOTS[cfg.seats[p]].side === s).length === 1 ? 0 : 1;
  $('#seats').innerHTML = G.order.map((p, i) => {
    const s = SLOTS[cfg.seats[p]], upright = s.side % 2 === 1 && !cfg.flat, room = (w / u - 68) / 2, narrow = upright && room < 32;
    const along = s.off * 16.5 * u * mid(s.side), edge = (upright ? (narrow ? 7.8 : 16) : 7.6) * u;
    const x = s.side === 1 ? edge : s.side === 3 ? w - edge : w / 2 + along, y = s.side === 2 ? edge : s.side === 0 ? h - edge : h / 2 + along * (narrow ? .9 : 1);
    const nm = nameOf(p), pic = !!photos[keyOf(p)], long = pic ? Math.max(...nm.split(' ').map(x => x.length)) : nm.length, fs = Math.min(pic && nm.includes(' ') ? 3.6 : 5.4, (pic ? 26 : 44) / long);
    return `<button class="seat${narrow ? ' narrow' : ''}${pic ? ' pic' : ''}" data-i="${i}" style="--c:${COLORS[p]};--fs:${narrow ? Math.min(2.9, 20 / nm.length) : fs};left:${x}px;top:${y}px;transform:rotate(${cfg.flat ? s.side * 90 : 0}deg)">${pic ? avatar(keyOf(p)) : ''}<div><b>${esc(nm)}</b><small></small></div></button>`;
  }).join('');
  $$('.seat').forEach(s => s.onclick = () => { if (G.phase === 'pick' && !drawing) deal(+s.dataset.i); });
}
// Auf dem iPhone ist der Bildschirm lang und schmal: Das Mittelfeld wird entlang der langen Seite größer. Auf dem iPad bleibt es quadratisch.
function sizeConsole(turn) {
  const st = $('#stage'), W = st.clientWidth, H = st.clientHeight, u = Math.min(W, H) / 100, ratio = Math.max(W, H) / Math.min(W, H), wide = W > H;
  let w = 68, h = 68;
  if (ratio > 1.6) {
    const long = Math.min(100, 100 * ratio - (wide && !cfg.flat ? 66 : 32)), edge = G.order.some(p => SLOTS[cfg.seats[p]].side % 2 !== +wide);
    const short = edge ? 68 : 94;
    [w, h] = wide === (turn % 180 === 0) ? [long, short] : [short, long];
  }
  const c = $('#console'), f = $('#frame');
  c.style.setProperty('--w', w); c.style.setProperty('--h', h);
  c.classList.toggle('tall', h > 80); c.classList.toggle('broad', w > 80); f.setAttribute('viewBox', `0 0 ${w} ${h}`);
  f.querySelectorAll('rect').forEach(e => { e.setAttribute('x', 1); e.setAttribute('y', 1); e.setAttribute('width', w - 2); e.setAttribute('height', h - 2); });
}
function render() {
  const pick = waiting(), deals = G.phase === 'deal', raffle = G.phase === 'raffle', p = G.phase === 'pick' || raffle ? -1 : player();
  $('#console').classList.toggle('raffle', raffle);
  $('#stage').classList.toggle('picking', pick && !deals);
  $('#buttons').hidden = pick; $('#finish').hidden = pick; $('#draw').hidden = !pick || deals; $('#dealt').hidden = !deals; $('#draw').disabled = false;
  $('#pause').hidden = false;
  paint(raffle ? '#33277a' : p < 0 ? '#1d5fc4' : COLORS[p]);
  $('#who').innerHTML = deals ? 'Jeder zieht 14 Steine' : pick ? 'Wer fängt an?' : raffle ? 'Wer ist dran?' : `${face(p)}<span>${esc(nameOf(p))} ist dran</span>`;
  $('#who').style.fontSize = p >= 0 && nameOf(p).length > 11 ? 'calc(var(--u)*4.8)' : '';
  $$('.seat').forEach(s => {
    const i = G.order[s.dataset.i];
    s.classList.toggle('on', p >= 0 && +s.dataset.i === G.cur);
    s.querySelector('small').innerHTML = (photos[keyOf(i)] ? '' : badge(keyOf(i))) + (pick ? '' :
      (G.rules.jokers ? `<span>${use('joker')}${G.jokers[i]} ×</span>` : '') + (G.bank[i] ? `<span>+${clock(G.bank[i] / 1000)}</span>` : ''));
  });
  const turn = raffle ? (angle % 360 + 360) % 360 : p < 0 || !cfg.flat ? 0 : SLOTS[cfg.seats[p]].side * 90;
  sizeConsole(turn);
  angle += ((turn - angle) % 360 + 540) % 360 - 180;
  $('#console').style.transform = `rotate(${angle}deg)`;
  if (p >= 0 && !pick) {
    const n = G.jokers[p], j = $('#joker');
    j.hidden = !G.rules.jokers; j.disabled = !n;
    j.querySelector('span').textContent = n ? `noch ${n} ×` : 'aufgebraucht';
  }
  shown = ''; showTime();
}
function showTime() {
  const el = $('#time');
  if (waiting()) {
    el.className = 'hint';
    el.textContent = G.phase === 'pick' ? 'Jeder zieht einen Stein. Wer die höchste Zahl hat, tippt auf seinen Namen.'
      : cfg.games.length && nextStarter() === player() ? `Alle Steine neu mischen. ${nameOf(player())} ${cfg.starter === 'winner' ? 'hat gewonnen' : 'hatte die meisten Punkte'} und fängt an.`
      : (G.order.length > 4 ? 'Ihr seid mehr als 4: Nehmt das große Spiel oder zwei Spiele zusammen. ' : 'Vorher alle Steine zurücklegen und neu mischen. ') + `Dann beginnt ${nameOf(player())}.`;
    shown = ''; $('#ring').style.strokeDasharray = '100 100'; $('#console').classList.remove('hurry'); return; }
  if (G.phase === 'raffle') { el.className = ''; el.innerHTML = '<i>?</i>'; shown = ''; $('#ring').style.strokeDasharray = '100 100'; $('#console').classList.remove('hurry'); return; }
  const sec = Math.ceil(G.left / 1000), txt = clock(sec);
  if (txt !== shown) { shown = txt; el.className = txt.length > 4 ? 'long' : ''; el.innerHTML = [...txt].map(c => `<i${c === ':' ? ' class="c"' : ''}>${c}</i>`).join(''); }
  $('#ring').style.strokeDasharray = 100 * G.left / G.total + ' 100';
  $('#console').classList.toggle('hurry', G.phase === 'run' && sec <= 10);
}
new ResizeObserver(() => { // nur bei echter Größenänderung neu aufbauen, sonst geht ein Tipp auf ein Namensschild verloren
  const st = $('#stage'); if (G && !$('#game').hidden && laid !== st.clientWidth + 'x' + st.clientHeight) { layout(); render(); }
}).observe($('#stage'));

/* ---------- Pause, Ende, Sieger ---------- */
const closePanel = () => { $('#overlay').hidden = true; stopConfetti(); hush(); };
/* Liegt das Gerät auf dem Tisch, bleibt die Anzeige nach der Runde bei dem Spieler, der sie beendet hat (cfg.turn, bis zur nächsten Runde). */
const turnOf = p => cfg.flat ? SLOTS[cfg.seats[p]].side * 90 : 0;
let aimed = 0;
function aim(deg) {
  aimed = deg; const o = $('#overlay'), side = deg % 180 !== 0, w = side ? innerHeight : innerWidth, h = side ? innerWidth : innerHeight;
  o.dataset.turn = deg; o.classList.toggle('narrow', w <= 620); o.classList.toggle('low', h <= 500);
  o.style.cssText = deg ? `inset:auto;left:50%;top:50%;width:${w}px;height:${h}px;transform:translate(-50%,-50%) rotate(${deg}deg)` : '';
}
addEventListener('resize', () => aim(aimed));
function panel(html, actions) {
  aim(G ? 0 : cfg.turn || 0);
  $('#panel').className = ''; $('#panel').innerHTML = html; $('#overlay').hidden = false;
  for (const [sel, fn] of Object.entries(actions)) $$('#panel ' + sel).forEach(b => b.onclick = () => fn(b));
}
function halt() { // Uhr und Auslosung anhalten
  if (G.phase === 'raffle') { G.phase = 'pause'; saveGame(); } // wer dran ist, steht schon fest
  if (drawing) { clearTimeout(drawing); drawing = null; render(); }
  if (G.phase === 'hand' || G.phase === 'run') { tick(); G.phase = 'pause'; saveGame(); }
  showTime();
}
$('#home').onclick = () => { if (G) { halt(); askMenu(resume); } };
/* Ein Spiel besteht aus mehreren Runden. Im Hauptmenü läuft nie ein Spiel, dorthin geht es nur über diese Warnung oder nach dem Spielende. */
function askMenu(back) {
  panel(`<svg class="alarm" viewBox="0 0 100 90" aria-hidden="true"><path d="M50 6 95 84H5z" fill="#ffc928" stroke="#22252b" stroke-width="6" stroke-linejoin="round"/><path d="M50 34v24M50 70v1" stroke="#22252b" stroke-width="9" stroke-linecap="round"/></svg>
    <h2>Spiel wirklich beenden?</h2><p><b>Achtung: Das aktuelle Spiel wird damit beendet.</b> Die Punktetabelle wird gelöscht, und ihr fangt im Hauptmenü von vorne an.</p><p>Eure Spieler und Medaillen bleiben.</p>
    <button class="tile gold big" data-a="on">Nein, weiterspielen</button><button class="tile danger big" data-a="menu">Ja, Spiel beenden</button>`, { '[data-a=on]': back, '[data-a=menu]': toSetup });
}
const roundText = n => `Runde ${n}${cfg.rounds ? ` von ${Math.max(n, cfg.rounds)}` : ''}`;
function pause() {
  if (!G) return;
  halt();
  const started = !waiting();
  panel(`<h2>Pause</h2><p>${roundText(cfg.games.length + 1)}</p><button class="tile gold big" data-a="on">Weiterspielen</button>
    <div class="grid">${started && past.length ? '<button class="soft" data-a="undo">Letzten Zug zurück</button>' : ''}${started ? '<button class="soft" data-a="end">Runde beenden</button>' : ''}
    ${cfg.games.length ? '<button class="soft" data-a="table">Punktestand</button>' : ''}<button class="soft" data-a="setup">Einstellungen</button><button class="soft" data-a="snd"></button><button class="soft" data-a="rules">Anleitung</button><button class="soft" data-a="menu">Hauptmenü</button></div>`, {
    '[data-a=on]': resume, '[data-a=undo]': undo, '[data-a=end]': askWinner, '[data-a=rules]': () => showRules(pause), '[data-a=setup]': openSettings, '[data-a=menu]': () => askMenu(pause),
    '[data-a=table]': () => { panel(`<h2>Punktestand</h2>${scoreTable()}<div class="foot"><button class="tile gold big" data-a="back">Zurück</button></div>`, { '[data-a=back]': pause }); $('#panel').classList.add('wide'); },
    '[data-a=snd]': b => { cfg.sound = cfg.sound ? 0 : 1; saveCfg(); label(b); play.next(); }
  });
  const label = b => b.textContent = cfg.sound ? 'Ton ist an' : 'Ton ist aus';
  label($('#panel [data-a=snd]'));
}
// Einstellungen mitten im Spiel: nur die Regeln, danach geht es genau dort weiter
function openSettings() {
  closePanel(); paint('#1d5fc4');
  $('#setup').classList.add('ingame'); $('[data-page="2"]').append($('#flat'));
  $('#game').hidden = true; $('#setup').hidden = false; showStep(2);
}
function closeSettings() { $('#setup').classList.remove('ingame'); $('[data-page="1"]').append($('#flat')); }
function leaveSettings() {
  closeSettings(); saveCfg();
  const more = cfg.jokers - G.rules.jokers;
  if (more) { G.jokers = G.jokers.map(j => Math.max(0, j + more)); past.length = 0; }
  G.rules = rulesNow(); if (cfg.mode !== 'sum') G.bank.fill(0);
  $('#setup').hidden = true; $('#game').hidden = false; layout(); render(); saveGame(); pause();
}
$('#pause').onclick = pause;
$('#finish').onclick = () => {
  if (G.phase !== 'run') return;
  tick(); if (G.phase !== 'run') return;
  G.phase = 'pause'; saveGame(); showTime(); const p = player();
  panel(`<h2>${face(p)}${esc(nameOf(p))}</h2><p>Hast du alle deine Steine gelegt?</p><button class="tile gold big" data-a="yes">Ja, Runde beenden</button><button class="soft" data-a="no">Nein, weiterspielen</button>`, {
    '[data-a=yes]': () => { endGame(p); celebrate(); }, '[data-a=no]': resume
  });
  aim(turnOf(p));
};
function resume() { closePanel(); keepAwake(); if (G.phase === 'pause') handOver(); }
function undo() {
  const { turns, ...old } = JSON.parse(past.pop());
  G.next.unshift(G.cur); G.log.length = turns; Object.assign(G, old);
  G.left = Math.max(G.left, 10000); G.total = Math.max(G.total, G.left); // nach „Zeit um“ gibt es noch 10 Sekunden
  resume();
}
const playerButton = p => `<button class="player" data-p="${p}" style="--c:${COLORS[p]}">${face(p)}<span>${esc(nameOf(p))}</span></button>`;
function askWinner() {
  panel(`<h2>Wer hat alle Steine gelegt?</h2><div class="grid">${G.order.map(playerButton).join('')}</div>
    <div class="grid"><button class="soft" data-a="none">Keiner kann mehr legen</button><button class="soft" data-a="quit">Runde nicht werten</button><button class="soft" data-a="back">Doch weiterspielen</button></div>`, {
    '.player': b => { endGame(+b.dataset.p); celebrate(); }, '[data-a=none]': () => { endGame(null); showCount(); }, '[data-a=quit]': () => { cfg.turn = turnOf(player()); saveCfg(); G = null; store.set('game', null); letSleep(); showScores(); }, '[data-a=back]': resume
  });
}
/* E: Auswertung nach dem Spiel. tiles[p] = Liste der Steine, 14 = Joker. Wird gesichert, falls das iPad die App beim Fotografieren schließt. */
let E = store.get('eval');
const JOKER = 30; // Wert des Jokers laut Spielanleitung
const worth = k => k === 14 ? JOKER : k;
const sum = list => list.reduce((s, k) => s + worth(k), 0);
const saveEval = () => store.set('eval', E);
const crowns = i => cfg.games.filter(g => g.w === i).length;
const total = i => cfg.games.reduce((s, g) => s + (g.pts[i] || 0), 0);
// Zwischen den Runden: nichts vom Spielfeld oder von den Einstellungen im Hintergrund
const bare = () => { $('#setup').hidden = $('#game').hidden = true; };
function endGame(w) {
  cfg.turn = turnOf(w ?? player()); saveCfg();
  E = { w, order: G.order.slice(), tiles: {} }; saveEval();
  G = null; store.set('game', null); letSleep();
}
function celebrate() {
  bare(); const p = E.w; paint(COLORS[p]); play.win();
  panel(`${face(p) ? `<div class="hero">${face(p)}${use('crown')}</div>` : '<svg class="crown"><use href="#i-crown"/></svg>'}<h2>${esc(nameOf(p))} gewinnt die Runde!</h2>
    <button class="tile gold big" data-a="count">Steine zählen</button><button class="soft" data-a="skip">Ohne Punkte weiter</button>`, {
    '[data-a=count]': showCount, '[data-a=skip]': () => { addRound(p, {}); }
  });
  confetti();
}
const losers = () => E.order.filter(p => p !== E.w);
function showCount() {
  bare();
  stopConfetti(); paint('#1d5fc4'); drop();
  const all = losers().every(p => E.tiles[p]);
  panel(`<h2>Wer hat noch Steine?</h2><p>Fotografiert eure restlichen Steine. Der Joker zählt ${JOKER}.</p>
    <div class="list">${losers().map(p => `<div style="--c:${COLORS[p]}">${face(p)}<b>${esc(nameOf(p))}</b>${E.tiles[p]
      ? `<button class="done" data-edit="${p}" aria-label="${esc(nameOf(p))}: ${sum(E.tiles[p])} Punkte, ändern">${sum(E.tiles[p])}</button>`
      : `<button class="soft" data-edit="${p}">Eintippen</button><button class="tile gold" data-shot="${p}">${use('camera')}Foto</button>`}</div>`).join('')}</div>
    <div class="foot"><button class="tile gold big" data-a="book"${all ? '' : ' disabled'}>${all ? 'In die Tabelle eintragen' : 'Es fehlen noch Steine'}</button></div>
    <button class="soft" data-a="skip">Ohne Punkte weiter</button>`, {
    '[data-shot]': b => shoot(+b.dataset.shot), '[data-edit]': b => showTiles(+b.dataset.edit), '[data-a=book]': book,
    '[data-a=skip]': () => { if (E.w != null) return addRound(E.w, {}); E = null; saveEval(); showScores(); }
  });
  $('#panel').classList.add('wide');
}
/* Spielebuch: bleibt auch nach dem Leeren der Tabelle. Runde { t, w, who }, Gesamtsieg { f: Sieger, who, open } */
let log = store.get('log');
if (!log) { // schon gespielte Runden übernehmen
  cfg.games.forEach((g, i) => { g.t = i + 1; });
  log = cfg.games.map(g => ({ t: g.t, w: g.w, who: [...new Set([g.w, ...Object.keys(g.pts)])] }));
  store.set('log', log); saveCfg();
}
const saveLog = () => store.set('log', log);
const AWARDS = [[1, 'Erster Sieg', '#2f9e55'], [5, 'Bronze', '#c07a3c'], [10, 'Silber', '#98a2ae'], [25, 'Gold', '#f0b400'], [50, 'Meister', '#1a9fbd'], [100, 'Legende', '#8a4bc9']];
const wins = id => log.filter(g => g.w === id).length;
const medal = ([n, name, color], got = true) => `<svg class="medal${got ? '' : ' off'}" viewBox="0 0 100 120" role="img" aria-label="${name}${got ? '' : ', noch offen'}"><path d="M26 4h20l12 40H40zM74 4H54L42 44h18z" fill="#c8202f"/><circle cx="50" cy="76" r="40" fill="${color}"/><circle cx="50" cy="76" r="31" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="4"/><text x="50" y="${n > 99 ? 87 : 89}" text-anchor="middle" font-size="${n > 99 ? 30 : 37}" font-weight="800" fill="#fff">${n}</text></svg>`;
const stats = id => ({ n: log.filter(g => g.t && g.who.includes(id)).length, w: wins(id), f: log.filter(g => g.f && g.f.includes(id)).length });
const earned = id => AWARDS.filter(a => byId(id) && wins(id) >= a[0]);
// Kleines Abzeichen mit der Zahl der besten Medaille: 1, 5, 10, 25, 50 oder 100
function badge(id) {
  const a = earned(id).pop(); if (!a) return '';
  return `<svg class="badge" viewBox="0 0 40 40" role="img" aria-label="Medaille: ${a[1]}"><circle cx="20" cy="20" r="18" fill="${a[2]}" stroke="#fff" stroke-width="3"/><text x="20" y="${a[0] > 99 ? 26 : 27.5}" text-anchor="middle" font-size="${a[0] > 99 ? 17 : 21}" font-weight="800" fill="${[10, 25].includes(a[0]) ? '#22252b' : '#fff'}">${a[0]}</text></svg>`;
}
const avatar = id => `<i class="av">${faceFor(id) || `<em>${esc([...nameFor(id)][0])}</em>`}${badge(id)}</i>`;
function record(id) { // Kurzfassung der Erfolge fürs Profil
  const s = stats(id); if (!byId(id)) return '';
  return `<div class="record">${earned(id).length ? `<div>${earned(id).map(a => medal(a)).join('')}</div>` : ''}<p>${s.n ? `${tally(s.n, 'Runde', 'Runden')} gespielt, ${s.w} gewonnen${s.f ? `<br>${s.f} × Gesamtsieger` : ''}` : 'Noch keine Runde gespielt'}</p></div>`;
}
function addRound(w, pts) {
  const t = Date.now(), id = keyOf(w), who = E.order.map(keyOf);
  cfg.games.push({ t, w: id, pts: Object.fromEntries(Object.entries(pts).map(([i, v]) => [keyOf(+i), v])) }); saveCfg();
  log.push({ t, w: id, who }); saveLog(); E = null; saveEval();
  const won = byId(id) && AWARDS.find(a => a[0] === wins(id));
  won ? showAward(id, won) : showScores();
}
function showAward(id, a) {
  play.win(); paint(colorFor(id));
  panel(`<div class="bigmedal">${medal(a)}</div><h2>${a[1]} für ${esc(nameFor(id))}!</h2><p>${a[0] === 1 ? 'Die erste gewonnene Runde.' : `Schon ${a[0]} Runden gewonnen.`}</p><button class="tile gold big" data-a="on">Zu den Punkten</button><button class="soft" data-a="all">Alle Erfolge ansehen</button>`, { '[data-a=on]': showScores, '[data-a=all]': () => showAwards(showScores) });
  confetti();
}
function showAwards(back) {
  stopConfetti(); paint('#1d5fc4');
  const all = people.filter(p => !p.gone).map(p => ({ p, ...stats(p.id) }))
    .sort((a, b) => b.w - a.w || b.f - a.f || b.n - a.n || a.p.name.localeCompare(b.p.name, 'de'));
  panel(`<h2>Erfolge</h2>${all.length ? `<p>Medaillen gibt es für gewonnene Runden.</p><div class="awards">${all.map(({ p, n, w, f }) => {
    const k = AWARDS.findIndex(a => a[0] > w), next = AWARDS[k], from = k > 0 ? AWARDS[k - 1][0] : 0, left = next && next[0] - w;
    return `<article><header>${faceFor(p.id) || `<em>${esc([...p.name][0])}</em>`}<div><b>${esc(p.name)}</b>${f ? `<span>${use('crown')}${f} × Gesamtsieger</span>` : ''}</div></header>
      <dl><div><dd>${n}</dd><dt>gespielt</dt></div><div><dd>${w}</dd><dt>gewonnen</dt></div></dl>
      <div class="medals">${AWARDS.map(a => medal(a, w >= a[0])).join('')}</div>
      ${next ? `<div class="bar"><i style="width:${100 * (w - from) / (next[0] - from)}%"></i></div><small>Noch ${left} ${left === 1 ? 'Sieg' : 'Siege'} bis „${next[1]}“</small>` : '<small>Alle Medaillen geschafft!</small>'}</article>`;
  }).join('')}</div>` : '<p>Lege zuerst Spieler an. Dann siehst du hier, wer wie oft gespielt und gewonnen hat.</p>'}<div class="foot"><button class="tile gold big" data-a="back">Zurück</button></div>`, { '[data-a=back]': back });
  $('#panel').classList.add('wide');
}
$('#awards').onclick = () => showAwards(closePanel);
function book() {
  // Jeder bekommt den Wert seiner restlichen Steine als Punkte. Am Schluss gewinnt, wer am wenigsten hat.
  const pts = {}; let w = E.w;
  for (const p of losers()) pts[p] = sum(E.tiles[p]);
  if (w == null) w = losers().slice().sort((a, b) => pts[a] - pts[b] || E.tiles[a].length - E.tiles[b].length)[0];
  else pts[w] = 0;
  play.win(); addRound(w, pts);
}

/* Fotografieren und Steine lesen */
let shotFor = null, pic = null, reader = null;
const drop = () => { if (pic) URL.revokeObjectURL(pic.url); pic = null; };
function shoot(p) { shotFor = p; const f = $('#tileShot'); f.value = ''; f.click(); }
function loadImage(file) {
  return new Promise((ok, no) => { const i = new Image(), url = URL.createObjectURL(file); i.onload = () => ok({ i, url }); i.onerror = () => { URL.revokeObjectURL(url); no(new Error('Bild')); }; i.src = url; });
}
function shrink(img, max) {
  const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c;
}
async function readTiles(canvas) {
  const image = await createImageBitmap(canvas);
  return new Promise((ok, no) => {
    try { reader = reader || new Worker('erkennung.js'); } catch (e) { return no(e); }
    const late = setTimeout(() => { reader.terminate(); reader = null; no(new Error('Zeit')); }, 45000);
    reader.onmessage = e => { clearTimeout(late); e.data.error ? no(new Error(e.data.error)) : ok(e.data); };
    reader.onerror = e => { clearTimeout(late); reader = null; no(e); };
    reader.postMessage({ image }, [image]);
  });
}
$('#tileShot').onchange = async e => {
  const file = e.target.files[0], p = shotFor; if (!file || p == null || !E) return;
  panel(`<h2>Ich lese die Steine</h2><svg class="crown think"><use href="#i-joker"/></svg>`, {});
  let found = [], note = '';
  drop();
  try {
    const { i, url } = await loadImage(file), c = shrink(i, 1408);
    const r = await readTiles(c); URL.revokeObjectURL(url);
    const t = document.createElement('canvas'), x = t.getContext('2d'), odd = r.turn % 2;
    t.width = odd ? c.height : c.width; t.height = odd ? c.width : c.height;
    x.translate(t.width / 2, t.height / 2); x.rotate(r.turn * Math.PI / 2); x.drawImage(c, -c.width / 2, -c.height / 2);
    const blob = await new Promise(ok => t.toBlob(ok, 'image/jpeg', .85));
    const row = Math.max(...r.tiles.map(a => a.t), .01) * .8; // Lesereihenfolge: Zeilen, dann von links
    const rows = []; for (const a of r.tiles.sort((a, b) => a.y - b.y)) { const l = rows.find(l => Math.abs(l[0].y - a.y) < row); l ? l.push(a) : rows.push([a]); }
    found = rows.flatMap(l => l.sort((a, b) => a.x - b.x));
    pic = { url: URL.createObjectURL(blob), ratio: t.height / t.width };
    if (!found.length) note = 'Ich habe keine Steine gefunden. Geh näher heran oder tippe sie ein.';
  } catch (err) { note = 'Das Foto ließ sich nicht lesen. Versuch es noch einmal oder tippe die Steine ein.'; }
  if (E) showTiles(p, found.map(a => ({ k: a.k, x: a.x, y: a.y, t: a.t, unsure: a.p < .6 })), note);
};
function showTiles(p, found, note = '') {
  let list = found || (E.tiles[p] || []).map(k => ({ k }));
  if (!found) drop();
  const tileFace = k => k === 14 ? use('joker') : k;
  panel(`<h2>${face(p)}${esc(nameOf(p))}</h2>
    ${pic ? `<div class="photo"><div style="aspect-ratio:${1 / pic.ratio};--r:${1 / pic.ratio}"><img src="${pic.url}" alt="Foto der Steine"><span id="marks"></span></div></div>` : ''}
    <p id="hint"></p><div id="rest"></div>
    <div id="keys">${Array.from({ length: 14 }, (_, i) => `<button data-k="${i + 1}" aria-label="${i === 13 ? 'Joker' : i + 1} dazu">${tileFace(i + 1)}</button>`).join('')}</div>
    <button class="tile gold big" data-a="ok"></button>
    <div class="grid"><button class="soft" data-a="shot">${pic ? 'Neues Foto' : 'Foto machen'}</button><button class="soft" data-a="back">Zurück</button></div>`, {
    '[data-k]': b => { list.push({ k: +b.dataset.k }); play.draw(); show(); },
    '[data-a=ok]': () => { E.tiles[p] = list.map(a => a.k); saveEval(); play.next(); showCount(); },
    '[data-a=shot]': () => shoot(p), '[data-a=back]': showCount
  });
  $('#panel').classList.add('wide'); if (pic) $('#panel').classList.add('withpic');
  const show = () => {
    const ks = list.map(a => a.k), q = list.some(a => a.unsure);
    $('#hint').textContent = note || (list.length ? `${ks.length === 1 ? '1 Stein' : ks.length + ' Steine'}. ${q ? 'Bei „?“ bin ich unsicher. ' : ''}Falschen Stein antippen, dann ist er weg. Fehlenden unten dazutippen.` : 'Tippe unten auf deine restlichen Steine.');
    $('#rest').innerHTML = list.map((a, i) => `<button data-n="${i}" class="${a.unsure ? 'unsure' : ''}" aria-label="${a.k === 14 ? 'Joker' : a.k} entfernen">${tileFace(a.k)}</button>`).join('');
    $$('#rest button').forEach(b => b.onclick = () => { list.splice(+b.dataset.n, 1); note = ''; show(); });
    if (pic) $('#marks').innerHTML = list.filter(a => a.x != null).map(a => `<i class="${a.unsure ? 'unsure' : ''}" style="left:${a.x * 100}%;top:${(a.y + a.t * .62) / pic.ratio * 100}%;--w:${a.t * 100}">${tileFace(a.k)}</i>`).join('');
    $('[data-a=ok]').disabled = !ks.length;
    $('[data-a=ok]').textContent = !ks.length ? 'Noch keine Steine' : sum(ks) === 1 ? '1 Punkt, stimmt' : `${sum(ks)} Punkte, stimmt`;
  };
  show();
}

/* Punktetabelle */
const ranked = () => [...new Set(cfg.games.flatMap(g => Object.keys(g.pts)))];
// Punkte auf dem iPhone: ein Spieler je Zeile, die Summe immer sichtbar, ältere Runden nach rechts wischen
const slim = (who, played, best) => `<div class="scroll"><table class="slim"><thead><tr><th>Name</th><th>Gesamt</th>${cfg.games.map((_, n) => `<th>${cfg.games.length - n}.</th>`).join('')}</tr></thead><tbody>${who.map(i =>
  `<tr><th style="--c:${colorFor(i)}"><div>${faceFor(i)}<span>${esc(nameFor(i))}</span></div></th><td class="sum${played.includes(i) && total(i) === best ? ' lead' : ''}">${played.includes(i) ? total(i) : '–'}</td>${cfg.games.slice().reverse().map(g =>
    `<td>${g.w === i ? use('crown') : ''}${i in g.pts ? g.pts[i] : g.w === i ? '' : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function scoreTable() {
  const played = ranked(), who = [...new Set([...COLORS.map((_, i) => keyOf(i)).slice(0, cfg.count), ...played, ...cfg.games.map(g => g.w).filter(Boolean)])], best = Math.min(...played.map(total));
  who.sort((a, b) => played.includes(b) - played.includes(a) || total(a) - total(b) || crowns(b) - crowns(a));
  return `<p>Wer am wenigsten Punkte hat, liegt vorn.</p>${Math.min(innerWidth, innerHeight) <= 500 ? slim(who, played, best) : `<div class="scroll"><table><thead><tr><th>Runde</th>${who.map(i => `<th style="--c:${colorFor(i)}">${faceFor(i)}<span>${esc(nameFor(i))}</span></th>`).join('')}</tr></thead>
    <tbody>${cfg.games.map((g, n) => `<tr><th>${n + 1}</th>${who.map(i => `<td>${g.w === i ? use('crown') : ''}${i in g.pts ? g.pts[i] : g.w === i ? '' : '–'}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th>Gesamt</th>${who.map(i => `<td${played.includes(i) && total(i) === best ? ' class="lead"' : ''}>${played.includes(i) ? total(i) : '–'}</td>`).join('')}</tr></tfoot></table></div>`}`;
}
/* Nach jeder Runde: Tabelle und nur zwei Wege, nächste Runde oder Spiel beenden */
function showScores() {
  bare(); paint('#1d5fc4'); stopConfetti(); drop();
  const n = cfg.games.length, last = cfg.rounds && n >= cfg.rounds;
  panel(`<h2>${n ? `Punkte nach ${roundText(n)}` : 'Noch keine Punkte'}</h2>${n ? scoreTable() : '<p>Die Runde wurde nicht gewertet.</p>'}
    <div class="foot">${last ? '<p>Alle Runden sind gespielt.</p><button class="tile gold big" data-a="final">Wer hat gewonnen?</button>' : '<button class="tile gold big" data-a="again">Nächste Runde</button><button class="tile plain big" data-a="stop">Spiel beenden</button>'}</div>`, {
    '[data-a=again]': newGame, '[data-a=final]': finale,
    '[data-a=stop]': () => n ? panel(`<h2>Spiel beenden?</h2><p>Dann steht der Gewinner fest, und es kommt keine Runde mehr dazu.</p><button class="tile gold big" data-a="yes">Ja, wer hat gewonnen?</button><button class="tile plain big" data-a="no">Nein, zurück</button>`, { '[data-a=yes]': finale, '[data-a=no]': showScores }) : askMenu(showScores)
  });
  $('#panel').classList.add('wide');
}
const closeFinal = () => { log.forEach(l => delete l.open); saveLog(); };
function finale() {
  bare();
  // Ohne gezählte Steine entscheidet, wer die meisten Runden gewonnen hat
  const counted = ranked().length, value = i => counted ? total(i) : -crowns(i), all = (counted ? ranked() : [...new Set([...COLORS.map((_, i) => keyOf(i)).slice(0, cfg.count), ...cfg.games.map(g => g.w).filter(Boolean)])]).sort((a, b) => value(a) - value(b));
  const top = all.filter(i => value(i) === value(all[0]));
  log = log.filter(l => !l.open); log.push({ f: top, who: all, open: 1 }); saveLog(); // zählt einmal, auch wenn die App hier neu startet
  cfg.over = 1; saveCfg(); paint('#8f5f00'); play.grand();
  panel(`<div class="winners">${top.map(i => `<div class="hero" style="--c:${colorFor(i)}">${faceFor(i) || `<em>${esc([...nameFor(i)][0])}</em>`}${use('crown')}</div>`).join('')}</div><p class="ribbon">Gesamtsieger</p><h2>${top.map(i => esc(nameFor(i))).join(' und ')} ${top.length > 1 ? 'gewinnen' : 'gewinnt'} das Spiel!</h2>
    <ol>${all.map(i => `<li style="--c:${colorFor(i)}"><b>${1 + all.filter(k => value(k) < value(i)).length}.</b>${faceFor(i)}<span>${esc(nameFor(i))}</span><b>${counted ? total(i) : tally(crowns(i), 'Sieg', 'Siege')}</b></li>`).join('')}</ol>
    <div class="foot"><button class="tile gold big" data-a="fresh">Neues Spiel</button></div>`, { '[data-a=fresh]': toSetup });
  $('#panel').classList.add('grand'); confetti();
}
function sure(b, go, ask = 'Wirklich löschen?') { // erst beim zweiten Tippen löschen
  if (b.dataset.sure) return go();
  b.dataset.sure = 1; b.dataset.old = b.textContent; b.textContent = ask;
  setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = b.dataset.old; } }, 4000);
}

/* Profilfotos */
let gotFace = null, crop = null;
const takeFace = then => { gotFace = then; const f = $('#faceShot'); f.value = ''; f.click(); };
$('#faceShot').onchange = async e => {
  const file = e.target.files[0]; if (!file || !gotFace) return;
  try { const { i, url } = await loadImage(file); openCrop(i, url); }
  catch { const h = $('#personHint'); if (h) h.textContent = 'Das Foto ließ sich nicht öffnen. Nimm bitte ein anderes Bild.'; }
};
/* Ausschnitt wählen. Alle Maße in Kreisdurchmessern: Der Kreis ist 1 breit, x und y sind die Verschiebung der Bildmitte. */
function openCrop(i, url) {
  const w = i.naturalWidth, h = i.naturalHeight, m = Math.min(w, h);
  crop = { i, url, w: w / m, h: h / m, m, x: 0, y: .1 * (h / m - 1), z: 1, at: new Map() };
  $('#cropbox img').src = url; $('#cropsize').value = 1; $('#crop').hidden = false; placeCrop();
}
function placeCrop() {
  const c = crop, fit = (v, size) => { const r = (size * c.z - 1) / 2; return Math.min(r, Math.max(-r, v)); };
  c.x = fit(c.x, c.w); c.y = fit(c.y, c.h);
  const d = $('#cropbox i').getBoundingClientRect().width, s = $('#cropbox img').style;
  s.width = c.w * c.z * d + 'px'; s.height = c.h * c.z * d + 'px'; s.transform = `translate(-50%,-50%) translate(${c.x * d}px,${c.y * d}px)`;
}
function zoomCrop(z) { const k = Math.min(4, Math.max(1, z)) / crop.z; crop.z *= k; crop.x *= k; crop.y *= k; $('#cropsize').value = crop.z; placeCrop(); }
$('#cropsize').oninput = e => zoomCrop(+e.target.value);
{
  const box = $('#cropbox'), gap = () => { const [a, b] = [...crop.at.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  box.onpointerdown = e => { if (!crop) return; crop.at.set(e.pointerId, [e.clientX, e.clientY]); try { box.setPointerCapture(e.pointerId); } catch { } };
  box.onpointermove = e => {
    const old = crop && crop.at.get(e.pointerId); if (!old) return;
    const n = crop.at.size, before = n === 2 ? gap() : 0, d = $('#cropbox i').getBoundingClientRect().width;
    crop.at.set(e.pointerId, [e.clientX, e.clientY]);
    crop.x += (e.clientX - old[0]) / d / n; crop.y += (e.clientY - old[1]) / d / n;
    before ? zoomCrop(crop.z * gap() / before) : placeCrop();
  };
  box.onpointerup = box.onpointercancel = e => { if (crop) crop.at.delete(e.pointerId); };
}
function closeCrop() { URL.revokeObjectURL(crop.url); crop = null; $('#crop').hidden = true; $('#cropbox img').removeAttribute('src'); }
$('#cropno').onclick = closeCrop;
$('#cropok').onclick = () => {
  const { i, m, w, h, x, y, z } = crop, c = document.createElement('canvas'), g = c.getContext('2d'), side = m / z;
  c.width = c.height = 480; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, 480, 480);
  g.drawImage(i, (w / 2 - (x + .5) / z) * m, (h / 2 - (y + .5) / z) * m, side, side, 0, 0, 480, 480);
  closeCrop(); gotFace(c.toDataURL('image/jpeg', .82));
};
addEventListener('resize', () => { if (crop) placeCrop(); });

/* Anleitung zum Nachschlagen (Text in anleitung.js) */
function showRules(back) {
  panel(`<h2>Spielanleitung</h2><div class="rules">${RULES.map(([t, h]) => `<details name="rules"><summary>${t}</summary><div>${h}</div></details>`).join('')}</div><div class="foot"><button class="tile gold big" data-a="back">Zurück</button></div>`, { '[data-a=back]': back });
  $('#panel').classList.add('wide');
}
$('#rules').onclick = () => showRules(closePanel);
function toSetup() { // Hauptmenü: Hier ist das Spiel zu Ende und die Tabelle leer
  if (drawing) { clearTimeout(drawing); drawing = null; }
  G = null; store.set('game', null); E = null; saveEval(); letSleep();
  cfg.games = []; delete cfg.over; delete cfg.turn; closeFinal(); tidy(); savePeople(); saveCfg();
  if (inGame()) closeSettings();
  closePanel(); paint('#1d5fc4');
  $('#game').hidden = true; $('#setup').hidden = false; refresh(); showStep(0);
}
/* Profilbild antippen: groß zeigen, mit den Erfolgen. Im Spiel geht das auch über das Namensschild.
   Ausgenommen sind Stellen, an denen der Tipp eine Person auswählt oder das Foto ändert. */
document.addEventListener('click', e => {
  const at = s => e.target.closest && e.target.closest(s), f = at('.face'), seat = at('.seat');
  if (!f && !seat || at('#zoom,.chip,.player,#portrait') || seat && (!G || waiting())) return;
  const id = f && f.dataset.who || seat && keyOf(G.order[seat.dataset.i]); if (!id || !f && !byId(id)) return;
  e.stopPropagation(); e.preventDefault();
  $('#zoom').innerHTML = `${faceFor(id) || `<em style="--c:${colorFor(id)}">${esc([...nameFor(id)][0])}</em>`}<b>${esc(nameFor(id))}</b>${record(id)}<button>Schließen</button>`; $('#zoom').hidden = false;
}, true);
$('#zoom').onclick = () => { $('#zoom').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') $('#zoom').hidden = true; });
let party = 0;
function stopConfetti() { cancelAnimationFrame(party); $('#confetti').hidden = true; }
function confetti() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const c = $('#confetti'), x = c.getContext('2d'); c.hidden = false;
  const W = c.width = c.clientWidth, H = c.height = c.clientHeight, t0 = now();
  const bits = Array.from({ length: 130 }, (_, i) => ({ x: Math.random() * W, y: -Math.random() * H, v: 2.5 + Math.random() * 4, r: Math.random() * 7, n: 1 + i % 13, c: COLORS[i % 8] }));
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 20px Rubik';
  (function frame() {
    x.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.y += b.v; b.r += .04;
      x.save(); x.translate(b.x, b.y); x.rotate(Math.sin(b.r)); x.fillStyle = '#d9cba6'; x.fillRect(-14, -17, 28, 38); x.fillStyle = '#fff8e7'; x.fillRect(-14, -19, 28, 36); x.fillStyle = b.c; x.fillText(b.n, 0, 0); x.restore();
    }
    now() - t0 < 7000 ? party = requestAnimationFrame(frame) : stopConfetti();
  })();
}

/* ---------- Start ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (G && $('#overlay').hidden && !inGame()) pause(); }
  else if (G) keepAwake();
});
document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
refresh(); showStep(0);
function boot() { // dort weitermachen, wo die App zuletzt war
  const saved = store.get('game');
  if (saved && saved.order && saved.order.length === cfg.count) { G = { log: [saved.cur], next: [], ...saved, phase: 'pause' }; G.rules.times = G.rules.times || Array(8).fill(G.rules.time); openGame(); pause(); }
  else if (E) showCount();
  else if (cfg.over && cfg.games.length) finale();
  else if (cfg.games.length) showScores();
}
boot();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { } // Spielerliste und Punkte dauerhaft behalten
