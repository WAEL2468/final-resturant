const code = new URLSearchParams(location.search).get('c');
let map, mk = {}, line, timer, fitted = false, last = null;

function pin(emoji) { return L.divIcon({ className: '', html: `<div class="pin">${emoji}</div>`, iconSize: [38, 38], iconAnchor: [19, 19] }); }

function draw(o) {
  const pts = [];
  const place = (key, loc, emoji, label) => {
    if (!loc) return;
    pts.push([loc.lat, loc.lng]);
    if (!mk[key]) mk[key] = L.marker([loc.lat, loc.lng], { icon: pin(emoji) }).addTo(map).bindPopup(label);
    else mk[key].setLatLng([loc.lat, loc.lng]);
  };
  place('rest', o.restLoc, '🏪', 'المطعم');
  place('cust', o.custLoc, '🏠', 'موقعك');
  if (o.status === 'taken') place('drv', o.loc, '🛵', 'الكابتن ' + (o.driver || ''));
  if (o.status === 'done' && mk.drv) { map.removeLayer(mk.drv); delete mk.drv; }
  const route = [o.status === 'taken' && o.loc, o.custLoc].filter(Boolean).map((l) => [l.lat, l.lng]);
  if (line) { map.removeLayer(line); line = null; }
  if (route.length === 2) line = L.polyline(route, { color: '#E63F27', weight: 4, dashArray: '8 8' }).addTo(map);
  if (pts.length && (!fitted || o.status === 'taken')) {
    map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 16 }); fitted = true;
  }
}

function render(o) {
  const hasMap = o.restLoc || o.custLoc || o.loc;
  const stage = o.status === 'new' ? 0 : o.status === 'taken' ? 1 : 2;
  const spent = mins(Date.now() - o.time);
  const left = Math.max(0, o.eta - spent), leftMax = Math.max(left, o.etaMax - spent);
  const n = (x) => Number(x).toLocaleString('ar-EG');
  const msg = [
    'وصلنا طلبك. بنستنى كابتن يستلمه من المطعم.',
    `الكابتن ${o.driver || ''} استلم طلبك وهو في الطريق ليك.`,
    'الطلب وصل. بالهنا والشفا!'][stage];

  if (!$('#rd')) {
    $('#box').innerHTML = `
      <section class="ticket" aria-live="polite">
        <h1 id="ttl"></h1><p class="muted" id="sub"></p>
        <p class="status" id="msg"></p>
        <div class="eta" id="etaBox"><b id="etaN"></b><span id="etaU">دقيقة</span></div>
        <div class="roadmap" id="rd">
          <div class="fill" id="fill"></div>
          <div class="stop"><span>📥</span>اتسجّل</div>
          <div class="stop"><span>🛵</span>في الطريق</div>
          <div class="stop"><span>🏠</span>وصل</div>
        </div>
        <p class="muted" id="note"></p>
      </section>
      <div id="mapHost"></div>
      <div id="photoHost"></div>`;
  }
  $('#ttl').textContent = `${o.rest}، طلب رقم ${n(o.id)}`;
  $('#sub').textContent = `الإجمالي ${money(o.total)} منها توصيل ${money(o.fee)}. الدفع كاش عند الاستلام.`;
  $('#msg').textContent = msg;
  $$('#rd .stop').forEach((el, i) => { el.className = 'stop ' + (i < stage || stage === 2 ? 'done' : i === stage ? 'on' : ''); });
  $('#fill').style.width = ['0%', 'calc(50% - 35px)', 'calc(100% - 70px)'][stage];
  $('#etaBox').classList.toggle('hidden', stage === 2);
  if (stage < 2) { $('#etaN').textContent = left > 0 ? `${n(left)}–${n(leftMax)}` : 'قريب'; $('#etaU').textContent = left > 0 ? 'دقيقة تقريباً' : 'جداً'; }
  let note = '';
  if (stage === 1 && hasMap && !o.loc) note = 'موقع الكابتن هيظهر على الخريطة أول ما يشغّل الـ GPS.';
  if (stage === 1 && o.loc && Date.now() - o.loc.t > 90000) note = 'آخر تحديث لموقع الكابتن كان من فترة.';
  $('#note').textContent = note;

  if (hasMap) {
    if (!map) {
      $('#mapHost').innerHTML = '<div id="map" role="application" aria-label="خريطة التتبع"></div>';
      map = L.map('map').setView([25.9142, 32.7634], 14);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19 }).addTo(map);
    }
    draw(o);
  }
  if (stage === 2 && o.photo && !$('#photoHost img')) {
    $('#photoHost').innerHTML = '<h2 style="margin:22px 0 6px;text-align:center">صورة التسليم</h2><div class="polaroid"><img class="photo" alt="صورة تسليم الطلب"></div>';
    $('#photoHost img').src = o.photo;
  }
}

async function poll() {
  try {
    const o = await api('/api/track/' + encodeURIComponent(code));
    last = o; render(o);
    if (o.status === 'done') return;
  } catch (e) {
    if (e.status === 404) { $('#box').innerHTML = '<p class="err" style="padding:30px 0">الطلب مش موجود. اتأكد من الرابط.</p>'; return; }
    if (!last) $('#box').innerHTML = `<p class="err">${esc(e.message)}</p>`;
  }
  timer = setTimeout(poll, 5000);
}

if (!code) $('#box').innerHTML = '<p class="err" style="padding:30px 0">رابط التتبع ناقص.</p>';
else { poll(); document.addEventListener('visibilitychange', () => { if (!document.hidden && last && last.status !== 'done') { clearTimeout(timer); poll(); } }); }
