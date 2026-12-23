const $ = id => document.getElementById(id);
let state = 'idle', meters = 0, saved = 0, since = 0, last = null, watch = null, tick = null, lock = null;
let map = null, line = null, dot = null;

if (window.L) {
  map = L.map('map').setView([22.6, 79], 4);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '&copy; OpenStreetMap'}).addTo(map);
  line = L.polyline([], {color: '#16a34a', weight: 5}).addTo(map);
}

const elapsed = () => saved + (state === 'running' ? Date.now() - since : 0);
function clock(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600);
  const mmss = String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  return h ? h + ':' + mmss : mmss;
}
function pace(ms, m) {
  if (m < 50) return '--';
  const s = Math.round(ms / m);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function show() {
  $('dist').textContent = (meters / 1000).toFixed(2);
  $('time').textContent = clock(elapsed());
  $('pace').textContent = pace(elapsed(), meters);
}
function gap(a, b) {
  const r = Math.PI / 180;
  const x = Math.sin((b.latitude - a.latitude) * r / 2) ** 2 +
    Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin((b.longitude - a.longitude) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
}
function onPos(p) {
  const c = p.coords;
  if (c.accuracy > 30) { $('status').textContent = 'GPS signal kamzor hai...'; return; }
  $('status').textContent = state === 'paused' ? 'Paused' : 'GPS chal raha hai';
  const here = [c.latitude, c.longitude];
  if (map) {
    dot ? dot.setLatLng(here) : dot = L.circleMarker(here, {radius: 8}).addTo(map);
    map.setView(here, 17);
  }
  if (state !== 'running') return;
  const now = {latitude: c.latitude, longitude: c.longitude, t: p.timestamp};
  if (last) {
    const d = gap(last, now), secs = (now.t - last.t) / 1000;
    if (d < 4) return;                       // GPS jitter
    if (secs > 0 && d / secs > 12) return;   // impossible jump
    meters += d;
  }
  last = now;
  if (line) line.addLatLng(here);
  show();
}
async function keepAwake() {
  try { lock = await navigator.wakeLock.request('screen'); } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state !== 'idle') keepAwake();
});
function buttons() {
  $('start').disabled = state === 'running';
  $('start').textContent = state === 'paused' ? 'Resume' : 'Start';
  $('pause').disabled = state !== 'running';
  $('stop').disabled = state === 'idle';
}
$('start').onclick = () => {
  if (!navigator.geolocation) { $('status').textContent = 'Is phone me GPS support nahi mila'; return; }
  if (state === 'idle') {
    meters = 0; saved = 0;
    if (line) line.setLatLngs([]);
    watch = navigator.geolocation.watchPosition(onPos,
      e => $('status').textContent = e.code === 1 ? 'Location permission allow karo' : 'GPS nahi mil raha',
      {enableHighAccuracy: true, maximumAge: 0});
    tick = setInterval(show, 1000);
    keepAwake();
  }
  state = 'running'; since = Date.now(); last = null;
  buttons(); show();
};
$('pause').onclick = () => {
  saved = elapsed(); state = 'paused'; buttons(); show();
};
function load() {
  try { return JSON.parse(localStorage.getItem('runs')) || []; } catch (e) { return []; }
}
function history() {
  $('history').innerHTML = load().map(r =>
    `<li>${r.date} : ${(r.m / 1000).toFixed(2)} km, ${clock(r.ms)}, pace ${pace(r.ms, r.m)}</li>`).join('');
}
$('stop').onclick = () => {
  const ms = elapsed();
  state = 'idle';
  navigator.geolocation.clearWatch(watch);
  clearInterval(tick);
  if (lock) lock.release().catch(() => {});
  try {
    localStorage.setItem('runs', JSON.stringify([{date: new Date().toLocaleDateString('en-IN'), m: meters, ms}, ...load()].slice(0, 30)));
  } catch (e) {}
  $('status').textContent = 'Run save ho gayi';
  buttons(); history();
};
history();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
