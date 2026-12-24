'use strict';
/* Spielstand übertragen: alles in eine Datei schreiben und auf einem anderen Gerät einlesen.
   Die Datei kommt von außen: Es wird nur übernommen, was clean() Stück für Stück geprüft hat. */
const goodId = x => typeof x === 'string' && /^[A-Za-z0-9]{2,40}$/.test(x);
const goodPic = x => typeof x === 'string' && x.length < 1e6 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x);
const inside = (v, [lo, hi], or) => Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : or;

function saveFile() {
  const faces = {}; people.forEach(p => { if (photos[p.id]) faces[p.id] = photos[p.id]; });
  return JSON.stringify({ app: 'rummi-uhr', version: APP_VERSION, date: Date.now(), cfg, people, photos: faces, log });
}
function clean(text) {
  const d = JSON.parse(text), list = x => Array.isArray(x) ? x.slice(0, 20000) : [];
  if (!d || d.app !== 'rummi-uhr' || !Array.isArray(d.people) || !d.cfg) throw new Error('fremde Datei');
  const seen = new Set(), folk = [], faces = {};
  for (const p of list(d.people).slice(0, 300)) {
    if (!p || !goodId(p.id) || seen.has(p.id) || typeof p.name !== 'string' || !p.name.trim()) continue;
    const q = { id: p.id, name: p.name.trim().slice(0, 14) }, t = inside(p.time, LIMITS.time, null);
    if (t) q.time = t; if (p.gone) q.gone = 1;
    seen.add(p.id); folk.push(q); const pic = d.photos && d.photos[p.id]; if (goodPic(pic)) faces[p.id] = pic;
  }
  const c = d.cfg, n = inside(c.count, [2, 8], 4), who = Array.from({ length: 8 }, (_, i) => i < n && seen.has(list(c.who)[i]) ? c.who[i] : null);
  const seats = list(c.seats), fine = seats.length === n && new Set(seats).size === n && seats.every(s => Number.isInteger(s) && s >= 0 && s < 8);
  const stamp = t => Number.isFinite(t) ? t : 1;
  const games = list(c.games).filter(g => g && g.pts && typeof g.pts === 'object').map(g => ({
    t: stamp(g.t), w: goodId(g.w) ? g.w : null, pts: Object.fromEntries(Object.entries(g.pts).filter(([k, v]) => goodId(k) && Number.isFinite(v)))
  }));
  const book = list(d.log).filter(Boolean).map(l => {
    const ids = list(l.who).filter(goodId);
    if (Array.isArray(l.f)) return { f: l.f.filter(goodId), who: ids, ...(l.open ? { open: 1 } : {}) };
    return goodId(l.w) ? { t: stamp(l.t), w: l.w, who: ids } : null;
  }).filter(Boolean);
  return {
    date: Number.isFinite(d.date) ? d.date : null, people: folk, photos: faces, log: book,
    cfg: {
      count: n, who: who.map((w, i) => who.indexOf(w) === i ? w : null), seats: fine ? seats : DEFAULT_SEATS[n].slice(), games,
      time: inside(c.time, LIMITS.time, 60), jokers: inside(c.jokers, LIMITS.jokers, 3), bonus: inside(c.bonus, LIMITS.bonus, 30),
      mode: c.mode === 'sum' ? 'sum' : 'normal', flat: c.flat ? 1 : 0, sound: c.sound ? 1 : 0
    }
  };
}
/* Dazunehmen: gleiche Namen sind dieselbe Person. Übernommene alte Spieler heißen auf jedem Gerät p0 bis p7, deshalb zählt dort die id nicht.
   Zweimal dieselbe Datei einlesen ändert nichts. */
function join(d) {
  const mine = people.map(p => ({ ...p })), faces = { ...photos }, used = new Set([...mine.map(p => p.id), ...log.flatMap(l => l.who)]), map = {};
  for (const p of d.people) {
    const same = !p.gone && mine.find(q => !q.gone && q.name.toLowerCase() === p.name.toLowerCase()) || p.id.length > 2 && mine.find(q => q.id === p.id);
    if (same) { map[p.id] = same.id; if (same.time == null && p.time) same.time = p.time; if (!same.gone && !faces[same.id]) faces[same.id] = d.photos[p.id] || null; continue; }
    let id = p.id; for (let k = 1; used.has(id); k++) id = p.id + 'x' + k;
    used.add(id); map[p.id] = id; mine.push({ ...p, id }); faces[id] = d.photos[p.id] || null;
  }
  const to = id => map[id] || (/^g\d$/.test(id) || id.length > 2 ? id : 'x' + id);
  const key = l => JSON.stringify([l.t || 0, l.w || '', l.who, l.f || '']), have = {};
  log.forEach(l => { have[key(l)] = (have[key(l)] || 0) + 1; });
  const extra = d.log.map(l => l.f ? { f: l.f.map(to), who: l.who.map(to) } : { t: l.t, w: to(l.w), who: l.who.map(to) }).filter(l => !(have[key(l)]-- > 0));
  const games = cfg.games.length ? cfg.games : d.cfg.games.map(g => ({ t: g.t, w: g.w && to(g.w), pts: Object.fromEntries(Object.entries(g.pts).map(([k, v]) => [to(k), v])) }));
  return { people: mine, photos: faces, log: [...log, ...extra], cfg: { ...cfg, games } };
}
// Schreibt alles oder nichts: Reicht der Speicher nicht, kommt der alte Stand zurück.
function writeAll(d, swap) {
  const old = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('rummi-')).map(k => [k, localStorage[k]]));
  const wipe = () => Object.keys(localStorage).filter(k => k.startsWith('rummi-')).forEach(k => localStorage.removeItem(k));
  try {
    wipe();
    const put = (k, v) => localStorage.setItem('rummi-' + k, JSON.stringify(v));
    put('people', d.people); put('cfg', d.cfg); put('log', d.log);
    for (const p of d.people) if (d.photos[p.id]) put('face-' + p.id, d.photos[p.id]);
    if (!swap) for (const k of ['rummi-eval', 'rummi-game']) if (old[k]) localStorage.setItem(k, old[k]);
    return true;
  } catch { wipe(); for (const k in old) localStorage.setItem(k, old[k]); return false; }
}
const tally = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sums = d => `${tally(d.people.filter(p => !p.gone).length, 'Spieler', 'Spieler')} und ${tally(d.log.filter(l => l.t).length, 'gespielte Runde', 'gespielte Runden')}`;

function showMove() {
  panel(`<h2>Spielstand übertragen</h2><p>Spieler, Fotos, Punkte und Medaillen kommen in eine Datei. Die liest du auf dem anderen Gerät ein.</p>
    <button class="tile gold big" data-a="send">Spielstand senden</button>
    <button class="tile gold big" data-a="read">Spielstand einlesen</button>
    <p id="moveHint" aria-live="polite">Auf diesem Gerät: ${sums({ people, log })}.</p><button class="soft" data-a="back">Zurück</button>`, {
    '[data-a=send]': send, '[data-a=read]': () => { const f = $('#moveFile'); f.value = ''; f.click(); }, '[data-a=back]': closePanel
  });
}
async function send() {
  const text = saveFile(), d = new Date(), name = `Rummi-Uhr-Spielstand-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hint = t => { const h = $('#moveHint'); if (h) h.textContent = t; };
  const files = [['.json', 'application/json'], ['.txt', 'text/plain']].map(([end, type]) => new File([text], name + end, { type }));
  const file = navigator.canShare && files.find(f => { try { return navigator.canShare({ files: [f] }); } catch { return false; } });
  if (file) try { await navigator.share({ files: [file] }); return hint('Fertig. Jetzt auf dem anderen Gerät „Spielstand einlesen“ antippen.'); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'), url = URL.createObjectURL(files[0]);
  a.href = url; a.download = files[0].name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  hint('Die Datei liegt jetzt bei deinen Downloads.');
}
const refuse = (h, t) => panel(`<h2>${h}</h2><p>${t} Dein Spielstand ist unverändert.</p><button class="tile gold big" data-a="ok">Gut</button>`, { '[data-a=ok]': showMove });
$('#moveFile').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  let d; try { if (file.size > 3e7) throw new Error('zu groß'); d = clean(await file.text()); } catch { return refuse('Das ist kein Spielstand', 'Wähle die Datei, die mit „Rummi-Uhr-Spielstand“ anfängt.'); }
  const take = (data, swap) => {
    if (!writeAll(data, swap)) return refuse('Zu wenig Speicher', 'Der Spielstand passt nicht auf dieses Gerät.');
    sessionStorage.setItem('rummi-moved', '1'); location.reload();
  };
  const empty = !people.length && !log.length && !cfg.games.length, when = d.date ? ` vom ${new Date(d.date).toLocaleDateString('de-DE')}` : '';
  panel(`<h2>Spielstand${when}</h2><p>In der Datei: ${sums(d)}.</p>${empty ? '<button class="tile gold big" data-a="swap">Übernehmen</button>' : `<p>Auf diesem Gerät: ${sums({ people, log })}.</p>
    <button class="tile gold big" data-a="join">Dazunehmen</button><p>Alles hier bleibt. Neue Spieler, Runden und Medaillen kommen dazu.</p>
    <button class="soft" data-a="swap">Alles hier ersetzen</button>`}<button class="soft" data-a="back">Abbrechen</button>`, {
    '[data-a=join]': () => take(join(d), false), '[data-a=back]': showMove,
    '[data-a=swap]': b => empty ? take(d, true) : sure(b, () => take(d, true), 'Wirklich alles hier ersetzen?')
  });
};
$('#move').onclick = showMove;
if (sessionStorage.getItem('rummi-moved')) {
  sessionStorage.removeItem('rummi-moved');
  if ($('#overlay').hidden) panel(`<h2>Geschafft!</h2><p>Jetzt auf diesem Gerät: ${sums({ people, log })}.</p><button class="tile gold big" data-a="ok">Los geht’s</button>`, { '[data-a=ok]': closePanel });
}
