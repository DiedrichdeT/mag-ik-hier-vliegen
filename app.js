// Pagina-logica: kaart, locatie, vragen en uitkomst.
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#1E7B4B', '#B45309', '#B42318'];
  const TITLES = [
    ['Ja, je mag hier vliegen', 'Houd je aan de gewone regels.'],
    ['Ja, met voorwaarden', 'Lees de punten hieronder voor je opstijgt.'],
    ['Nee, niet zo', 'Pas je plan aan of kies een andere plek.']
  ];
  // Centrum van plaatsen, bij benadering. Tik daarna op de kaart voor de precieze plek.
  const TOWNS = [
    ['Zoetermeer', 52.0575, 4.4931], ['Benthuizen', 52.0795, 4.5442], ['Pijnacker', 52.0196, 4.4290],
    ['Bleiswijk', 52.0108, 4.5339], ['Berkel en Rodenrijs', 51.9931, 4.4756], ['Den Haag', 52.0705, 4.3007],
    ['Delft', 52.0116, 4.3571], ['Leiden', 52.1601, 4.4970], ['Gouda', 52.0116, 4.7104], ['Rotterdam', 51.9225, 4.4792]
  ];

  let zones = [], pos = null, map = null, marker = null;
  const state = { pos: null, h: 50, whenmode: 'now', when: '', crowd: false, road: false, vlos: false };

  const save = () => { try { localStorage.setItem('dronecheck', JSON.stringify(state)); } catch (e) {} };
  const load = () => { try { return JSON.parse(localStorage.getItem('dronecheck') || 'null'); } catch (e) { return null; } };

  function setMsg(t) { $('msg').textContent = t || ''; }

  function initMap() {
    if (!window.L) { $('map').textContent = 'De kaart kon niet laden. Kies een plaats of plak coördinaten.'; return; }
    map = L.map('map', { zoomControl: true, attributionControl: true }).setView([52.0575, 4.4931], 12);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    // Kan de straatkaart niet laden (zoals in deze weergave)? Dan een eenvoudige landkaart met plaatsnamen.
    let fallback = false;
    tiles.on('tileerror', () => {
      if (fallback) return;
      fallback = true;
      map.removeLayer(tiles);
      fetch('base.json').then((r) => r.json()).then((base) => {
        base.forEach((c) => L.polygon(c.p.map((poly) => poly.map((r) => r.map((x) => [x[1], x[0]]))),
          { color: '#8A9AAA', weight: 1, fillColor: c.n === 'Netherlands' ? '#EDEFE6' : '#E2E4DC', fillOpacity: 1, interactive: false }).addTo(map).bringToBack());
      }).catch(() => {});
      TOWNS.forEach((t) => L.circleMarker([t[1], t[2]], { radius: 3, color: '#44586C', weight: 1, fillOpacity: 1, interactive: false })
        .bindTooltip(t[0], { permanent: true, direction: 'right', className: 'town' }).addTo(map));
      setMsg('De straatkaart kan hier niet laden. Je ziet een eenvoudige kaart met plaatsnamen; de zones kloppen wel.');
    });
    const style = (z) => {
      if (/CTR Zone 3/i.test(z.n)) return { color: '#1E7B4B', weight: 2, fill: false, dashArray: '6 6' };
      if (z.k === 'open') return { color: '#B45309', weight: 1, fillOpacity: 0.08 };
      if (z.k === 'toestemming') return { color: '#B45309', weight: 1, fillOpacity: 0.15 };
      if (z.lo >= 120) return null;
      return { color: '#B42318', weight: 1, fillOpacity: 0.2 };
    };
    zones.forEach((z) => {
      const st = style(z);
      if (!st) return;
      const layer = z.c
        ? L.circle([z.c[1], z.c[0]], Object.assign({ radius: z.c[2] }, st))
        : L.polygon(z.p.map((r) => r.map((c) => [c[1], c[0]])), st);
      layer.bindTooltip(z.n, { sticky: true });
      layer.on('click', (e) => setPos(e.latlng.lat, e.latlng.lng, 'Gekozen op de kaart'));
      layer.addTo(map);
    });
    map.on('click', (e) => setPos(e.latlng.lat, e.latlng.lng, 'Gekozen op de kaart'));
  }

  function setPos(lat, lon, label, zoom) {
    pos = { lat, lon, label };
    state.pos = pos; save();
    $('place').textContent = label + ': ' + lat.toFixed(5) + ', ' + lon.toFixed(5);
    if (map) {
      if (!marker) marker = L.circleMarker([lat, lon], { radius: 9, color: '#fff', weight: 3, fillColor: '#1F5FD1', fillOpacity: 1 }).addTo(map);
      else marker.setLatLng([lat, lon]);
      if (zoom) map.setView([lat, lon], zoom);
    }
    update();
  }

  function when() {
    if (state.whenmode === 'pick' && state.when) { const d = new Date(state.when); if (!isNaN(d)) return d; }
    return new Date();
  }

  const hm = (d) => d ? d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) : '–';

  function update() {
    if (!pos || !zones.length) return;
    const r = DroneLogic.decide(zones, { lat: pos.lat, lon: pos.lon, height: state.h, date: when(), crowd: state.crowd, road: state.road, vlos: state.vlos });
    const t = TITLES[r.level];
    $('verdict').style.background = COLORS[r.level];
    $('verdict').innerHTML = '<b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span>';
    $('reasons').innerHTML = r.reasons.map((x) => '<li><span class="dot" style="background:' + COLORS[x.lv] + '"></span><span>' + esc(x.text) + '</span></li>').join('');
    $('sun').textContent = 'Daglicht op deze dag: ' + hm(r.daylight.start) + ' tot ' + hm(r.daylight.end) + ' (burgerlijke schemering). ' + (r.dark ? 'Op het gekozen moment is het donker.' : 'Op het gekozen moment is het licht.');
  }

  function gps() {
    setMsg('');
    if (!navigator.geolocation) { setMsg('Locatie is hier niet beschikbaar. Tik op de kaart of kies een plaats.'); return; }
    $('gps').textContent = 'Locatie zoeken…';
    navigator.geolocation.getCurrentPosition(
      (p) => { $('gps').textContent = 'Gebruik mijn locatie'; setPos(p.coords.latitude, p.coords.longitude, 'Je locatie', 15); },
      () => { $('gps').textContent = 'Gebruik mijn locatie'; setMsg('Je locatie kon niet worden opgehaald (geen toestemming, of niet beschikbaar in deze weergave). Tik op de kaart of kies een plaats.'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  }

  function parseCoords() {
    const m = /(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/.exec($('coords').value);
    if (!m) { setMsg('Typ twee getallen, bijvoorbeeld 52.0575, 4.4931.'); return; }
    let a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.'));
    if (a < 10 && b > 40) { const t = a; a = b; b = t; }
    if (a < 50 || a > 54 || b < 3 || b > 8) { setMsg('Deze coördinaten liggen niet in Nederland.'); return; }
    setMsg(''); setPos(a, b, 'Coördinaten', 15);
  }

  function bind() {
    $('town').innerHTML = '<option value="">Kies een plaats…</option>' + TOWNS.map((t, i) => '<option value="' + i + '">' + esc(t[0]) + ' (centrum)</option>').join('');
    $('town').addEventListener('change', (e) => { const t = TOWNS[e.target.value]; if (t) setPos(t[1], t[2], t[0] + ' centrum', 14); });
    $('gps').addEventListener('click', gps);
    $('go').addEventListener('click', parseCoords);
    $('coords').addEventListener('keydown', (e) => { if (e.key === 'Enter') parseCoords(); });
    $('h').addEventListener('input', (e) => { state.h = +e.target.value; $('hv').textContent = state.h + ' m'; save(); update(); });
    $('whenmode').addEventListener('change', (e) => { state.whenmode = e.target.value; $('when').hidden = state.whenmode !== 'pick'; save(); update(); });
    $('when').addEventListener('change', (e) => { state.when = e.target.value; save(); update(); });
    ['crowd', 'road', 'vlos'].forEach((k) => $(k).addEventListener('change', (e) => { state[k] = e.target.checked; save(); update(); }));
  }

  function restore(s) {
    if (!s) return;
    Object.assign(state, s);
    $('h').value = state.h; $('hv').textContent = state.h + ' m';
    $('whenmode').value = state.whenmode; $('when').hidden = state.whenmode !== 'pick'; $('when').value = state.when || '';
    ['crowd', 'road', 'vlos'].forEach((k) => { $(k).checked = !!state[k]; });
  }

  async function start(hot) {
    bind();
    const saved = (hot && hot.h) ? hot : load();
    restore(saved);
    window.claude?.hot?.snapshot?.(() => state);
    try {
      const res = await fetch('zones.json');
      const data = await res.json();
      zones = data.zones;
      $('src').textContent = 'Zones: officieel zonebestand (ED-318) versie ' + data.version + ', geldig ' +
        new Date(data.validFrom).toLocaleDateString('nl-NL') + ' t/m ' + new Date(data.validTo).toLocaleDateString('nl-NL') +
        '. Hulpmiddel, geen juridisch advies. GoDrone (LVNL) blijft leidend.';
    } catch (e) {
      setMsg('Het zonebestand kon niet laden. Probeer het opnieuw.');
      return;
    }
    initMap();
    if (state.pos) setPos(state.pos.lat, state.pos.lon, state.pos.label, 14);
  }

  if (window.claude?.hot?.ready) window.claude.hot.ready((d) => { if (d) restore(d); });
  start();
}
