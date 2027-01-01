// Beslislogica voor "Mag ik hier vliegen?" (C0-drone, open categorie A1).
// Puur rekenwerk, zonder pagina: ook te testen met Node.
(function (root) {
  var R = 6371000;
  var rad = function (d) { return d * Math.PI / 180; };

  function dist(lat1, lon1, lat2, lon2) {
    var a = Math.pow(Math.sin(rad(lat2 - lat1) / 2), 2) +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.pow(Math.sin(rad(lon2 - lon1) / 2), 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function inRing(lat, lon, ring) {
    var ins = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }

  // Afstand in meters van een punt tot de rand van een ring (vlakke benadering).
  function edgeDist(lat, lon, ring) {
    var kx = Math.cos(rad(lat)) * 111320, ky = 110540, best = Infinity;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var ax = (ring[j][0] - lon) * kx, ay = (ring[j][1] - lat) * ky;
      var bx = (ring[i][0] - lon) * kx, by = (ring[i][1] - lat) * ky;
      var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      var t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      var px = ax + t * dx, py = ay + t * dy;
      best = Math.min(best, Math.sqrt(px * px + py * py));
    }
    return best;
  }

  // Geeft {inside, d}: d = afstand tot de rand in meters (0 als je erin staat).
  function where(z, lat, lon) {
    if (z.c) {
      var d = dist(lat, lon, z.c[1], z.c[0]) - z.c[2];
      return { inside: d <= 0, d: Math.max(0, d) };
    }
    var outer = z.p[0];
    var inside = inRing(lat, lon, outer);
    for (var h = 1; inside && h < z.p.length; h++) if (inRing(lat, lon, z.p[h])) inside = false;
    if (inside) return { inside: true, d: 0 };
    var d2 = Infinity;
    for (var k = 0; k < z.p.length; k++) d2 = Math.min(d2, edgeDist(lat, lon, z.p[k]));
    return { inside: false, d: d2 };
  }

  var DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  // null = altijd actief; true/false = volgens rooster; 'special' = alleen op bepaalde dagen.
  function activeAt(z, date) {
    if (!z.s) return null;
    if (!z.s.length) return 'special';
    var day = DAYS[date.getUTCDay()];
    var hm = ('0' + date.getUTCHours()).slice(-2) + ':' + ('0' + date.getUTCMinutes()).slice(-2);
    for (var i = 0; i < z.s.length; i++) {
      var s = z.s[i];
      if (s[0].indexOf(day) >= 0 && hm >= s[1] && hm < s[2]) return true;
    }
    return false;
  }

  // Zonnehoogte in graden (NOAA-benadering).
  function sunAlt(date, lat, lon) {
    var jd = date.getTime() / 86400000 + 2440587.5, n = jd - 2451545.0;
    var L = (280.46 + 0.9856474 * n) % 360, g = rad((357.528 + 0.9856003 * n) % 360);
    var lam = rad(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
    var eps = rad(23.439 - 0.0000004 * n);
    var dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
    var gmst = (280.46061837 + 360.98564736629 * n) % 360;
    var ha = rad(gmst + lon) - ra;
    return Math.asin(Math.sin(rad(lat)) * Math.sin(dec) + Math.cos(rad(lat)) * Math.cos(dec) * Math.cos(ha)) * 180 / Math.PI;
  }

  // Begin en einde van de daglichtperiode (burgerlijke schemering, zon 6° onder de horizon).
  function daylight(date, lat, lon) {
    var d0 = new Date(date); d0.setHours(0, 0, 0, 0);
    var start = null, end = null, prev = sunAlt(d0, lat, lon) >= -6;
    for (var m = 1; m <= 1440; m++) {
      var t = new Date(d0.getTime() + m * 60000), up = sunAlt(t, lat, lon) >= -6;
      if (up && !prev && !start) start = t;
      if (!up && prev) end = t;
      prev = up;
    }
    return { start: start, end: end };
  }

  function fmtD(m) { return m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'; }

  // De beslissing. opts: {lat, lon, height, date, crowd, road, vlos}
  function decide(zones, o) {
    var reasons = [], level = 0, found = [], inCTR = false, zone3 = false, near = [];
    var add = function (lv, text) { reasons.push({ lv: lv, text: text }); if (lv > level) level = lv; };

    zones.forEach(function (z) {
      var w = where(z, o.lat, o.lon);
      if (w.inside && /CTR/i.test(z.n)) inCTR = true;
      if (z.lo >= o.height) return; // deze laag begint boven je vlieghoogte
      var act = activeAt(z, o.date);
      if (act === false) return;
      if (w.inside) found.push({ z: z, act: act });
      else if (w.d < 1000 && z.k !== 'open') near.push({ z: z, d: w.d, act: act });
    });

    found.forEach(function (f) {
      var z = f.z, when = f.act === 'special' ? ' Dit geldt alleen op bepaalde dagen: check GoDrone.' : '';
      if (z.k === 'verboden') add(f.act === 'special' ? 1 : 2, z.n + ': ' + (z.a ? 'hier mag niemand vliegen.' : 'met jouw drone mag je hier niet vliegen.') + when);
      else if (z.k === 'toestemming') add(f.act === 'special' ? 1 : 2, z.n + ': alleen met toestemming. ' + z.m + when);
      else if (/CTR Zone 3/i.test(z.n)) { zone3 = true; add(0, z.n + ': je mag hier tot 120 m zonder toestemming.'); }
      else {
        var mx = /max\s*(\d+)\s*m/i.exec(z.m);
        if (mx && o.height > +mx[1]) add(2, z.n + ': hier mag je maximaal ' + mx[1] + ' m hoog. Vlieg lager.');
        else add(1, z.n + ': ' + z.m);
      }
    });

    if (!found.length) add(0, inCTR ? 'Geen verbodsgebied op deze plek.' : 'Geen verbodsgebied en geen vliegveldzone (CTR) op deze plek.');

    near.sort(function (a, b) { return a.d - b.d; });
    var seen = {};
    near = near.filter(function (n) { if (seen[n.z.n]) return false; seen[n.z.n] = 1; return true; });
    near.slice(0, 3).forEach(function (n) {
      if (n.d < 300) add(1, 'Verbodsgebied op ' + fmtD(n.d) + ': ' + n.z.n + '. Blijf er ruim vandaan.');
      else add(0, 'Dichtstbijzijnde verbodsgebied op ' + fmtD(n.d) + ': ' + n.z.n + '.');
    });

    var dl = daylight(o.date, o.lat, o.lon);
    var dark = sunAlt(o.date, o.lat, o.lon) < -6;
    if (dark && inCTR) add(2, 'Het is donker en je bent in een vliegveldzone (CTR). In het donker vliegen mag hier niet.');
    else if (dark) add(1, 'Het is donker: zet het groene knipperlicht van de drone aan.');

    if (o.crowd) add(2, 'Nooit boven een groep mensen. Bij een evenement geldt vaak ook een tijdelijk verbod.');
    if (o.road) add(2, 'Niet boven een snelweg, spoorlijn of weg van 80 km/u of meer. Ernaast vliegen mag wel.');
    if (o.vlos) add(2, 'De drone moet altijd in zicht blijven.');

    var order = { 2: 0, 1: 1, 0: 2 };
    reasons.sort(function (a, b) { return order[a.lv] - order[b.lv]; });
    return { level: level, reasons: reasons, inCTR: inCTR, zone3: zone3, dark: dark, daylight: dl };
  }

  var api = { decide: decide, where: where, sunAlt: sunAlt, daylight: daylight, dist: dist, activeAt: activeAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DroneLogic = api;
})(this);
