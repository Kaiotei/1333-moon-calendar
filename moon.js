/* Moon Calendar - moon phase, calendars, feast days and live pressure. Settings come from
   the setup wizard (setup-kit.js); location is saved in this browser as moon_location. */
(function () {
  // Setup: the visitor's answers, saved in this browser only (setup-kit.js).
  var setup = SetupKit.start({
    key: 'moon_profile',
    title: 'Set up your moon calendar',
    defaults: { title: 'Moon Calendar', church: true, biblical: true, zodiac: true },
    steps: [
      { q: 'Let\'s make it yours.', hint: 'Everything you choose stays in this browser, on this device.', fields: [
        { id: 'title', type: 'text', label: 'What should we call it?', placeholder: 'e.g. The Garcia Family Moon Calendar', max: 40 }
      ] },
      { q: 'What should it show?', hint: 'You can change these any time with the Setup button.', fields: [
        { id: 'church', type: 'check', label: 'Church calendar: Easter, Advent, Pentecost and more' },
        { id: 'biblical', type: 'check', label: 'Biblical feasts: Passover, Shavuot, Tabernacles and more' },
        { id: 'zodiac', type: 'check', label: 'Sun sign (dates only, no horoscope)' }
      ] }
    ]
  });
  var CFG = setup.cfg;
  document.title = CFG.title;
  document.getElementById('app-title').textContent = CFG.title;
  document.getElementById('app-foot').textContent = CFG.title;
  document.getElementById('setup-open').onclick = setup.open;

  var M = window.MoonCalc;
  var lunK, gregY, gregM;
  var holByDay = {};
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var WX_CODES = {
    0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
    80: 'Rain showers', 81: 'Showers', 82: 'Violent showers', 95: 'Thunderstorm', 96: 'Storm + hail', 99: 'Storm + hail'
  };

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + d.getDate(); }
  function utcYmd(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function fromYmd(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function fmtLong(d) {
    return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function fmtDay(d) {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function easterSunday(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  function nthSundayBefore(date, n) {
    var d = addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -1);
    while (d.getDay() !== 0) d = addDays(d, -1);
    return addDays(d, -7 * (n - 1));
  }

  function nisan1Utc(year) {
    var start = new Date(Date.UTC(year, 2, 20, 0, 0, 0));
    var k = M.lastNewK(start);
    if (M.jdeOfPhase(k) < M.dateToJD(start) - 0.0001) k += 1;
    return { k: k, date: M.jdToDate(M.jdeOfPhase(k)) };
  }

  function addHol(map, date, name, note) {
    var key = ymd(date);
    if (!map[key]) map[key] = [];
    map[key].push({ name: name, note: note || '' });
  }

  function holidaysForYear(year) {
    var map = {};
    var xmas = new Date(year, 11, 25);
    var advent = nthSundayBefore(xmas, 4);
    var christKing = addDays(advent, -7);
    var easter = easterSunday(year);
    if (CFG.church) {
    addHol(map, new Date(year, 0, 6), 'Epiphany', 'Visit of the Magi.');
    addHol(map, advent, 'Advent begins', 'Fourth Sunday before Christmas.');
    addHol(map, christKing, 'Christ the King', 'Sunday before Advent.');
    addHol(map, addDays(easter, -46), 'Ash Wednesday', 'Start of Lent.');
    addHol(map, addDays(easter, -7), 'Palm Sunday', 'Entrance into Jerusalem.');
    addHol(map, addDays(easter, -2), 'Good Friday', 'The crucifixion.');
    addHol(map, easter, 'Easter', 'Western Gregorian computus.');
    addHol(map, addDays(easter, 39), 'Ascension', 'Forty days after Easter.');
    addHol(map, addDays(easter, 49), 'Pentecost', 'Fifty days after Easter.');
    addHol(map, addDays(easter, 56), 'Trinity Sunday', 'Sunday after Pentecost.');
    addHol(map, new Date(year, 10, 1), 'All Saints', 'November 1.');
    addHol(map, xmas, 'Christmas', 'Nativity of Jesus.');
    }

    if (!CFG.biblical) return map;
    var nisan = nisan1Utc(year);
    var n1 = new Date(nisan.date.getUTCFullYear(), nisan.date.getUTCMonth(), nisan.date.getUTCDate());
    addHol(map, n1, 'Nisan 1', 'First New Moon on or after March 20 UTC.');
    addHol(map, addDays(n1, 13), 'Passover', 'Nisan 14. Lamb and exodus.');
    addHol(map, addDays(n1, 14), 'Unleavened Bread begins', 'Nisan 15.');
    addHol(map, addDays(n1, 15), 'Firstfruits', 'Nisan 16.');
    addHol(map, addDays(n1, 20), 'Unleavened Bread ends', 'Nisan 21.');
    var sivan1 = M.jdToDate(M.jdeOfPhase(nisan.k + 2));
    var s1 = new Date(sivan1.getUTCFullYear(), sivan1.getUTCMonth(), sivan1.getUTCDate());
    addHol(map, addDays(s1, 5), 'Shavuot', 'Sivan 6. Weeks / first wheat.');
    var tish1d = M.jdToDate(M.jdeOfPhase(nisan.k + 6));
    var t1 = new Date(tish1d.getUTCFullYear(), tish1d.getUTCMonth(), tish1d.getUTCDate());
    addHol(map, t1, 'Trumpets', 'Tishrei 1.');
    addHol(map, addDays(t1, 9), 'Atonement', 'Tishrei 10.');
    addHol(map, addDays(t1, 14), 'Tabernacles begins', 'Tishrei 15.');
    addHol(map, addDays(t1, 20), 'Tabernacles ends', 'Tishrei 21.');
    return map;
  }

  function mergeYears(y) {
    var a = holidaysForYear(y - 1), b = holidaysForYear(y), c = holidaysForYear(y + 1);
    var out = {};
    [a, b, c].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        out[k] = (out[k] || []).concat(m[k]);
      });
    });
    return out;
  }

  function moonsOfYear(year) {
    var k = Math.round(M.approxK(new Date(year, 0, 15)));
    var list = [];
    for (var i = k - 3; i <= k + 16; i++) {
      var d = M.jdToDate(M.jdeOfPhase(i));
      if (d.getFullYear() === year) list.push(i);
    }
    return list;
  }

  function moonNumber(k) {
    var d = M.jdToDate(M.jdeOfPhase(k));
    var list = moonsOfYear(d.getFullYear());
    var idx = list.indexOf(k);
    if (idx >= 0) return { n: idx + 1, count: list.length, year: d.getFullYear() };
    return { n: 0, count: list.length, year: d.getFullYear() };
  }

  function drawMoon(phase) {
    var shadow = document.getElementById('moon-shadow');
    if (phase < 0.03 || phase >= 0.97) {
      shadow.style.width = '100%'; shadow.style.left = '0'; shadow.style.right = 'auto'; shadow.style.borderRadius = '50%';
    } else if (phase < 0.5) {
      shadow.style.left = '0'; shadow.style.right = 'auto';
      shadow.style.width = ((1 - phase * 2) * 100) + '%';
      shadow.style.borderRadius = '100px 0 0 100px';
    } else if (phase < 0.53) {
      shadow.style.width = '0%';
    } else {
      shadow.style.left = 'auto'; shadow.style.right = '0';
      shadow.style.width = (((phase - 0.5) * 2) * 100) + '%';
      shadow.style.borderRadius = '0 100px 100px 0';
    }
  }

  function holDots(key) {
    var list = holByDay[key] || [];
    return list.map(function (h, i) {
      return '<button type="button" class="hol-dot" data-key="' + key + '" data-i="' + i + '">' + h.name + '</button>';
    }).join('');
  }

  function renderGreg() {
    document.getElementById('greg-title').textContent = MONTHS[gregM] + ' ' + gregY;
    var first = new Date(gregY, gregM, 1);
    var startDow = first.getDay();
    var dim = new Date(gregY, gregM + 1, 0).getDate();
    var today = ymd(new Date());
    var html = '';
    var i;
    for (i = 0; i < startDow; i++) html += '<div class="cal-cell empty"></div>';
    for (var d = 1; d <= dim; d++) {
      var dt = new Date(gregY, gregM, d);
      var key = ymd(dt);
      html += '<div class="cal-cell' + (key === today ? ' today' : '') + '"><span class="num">' + d + '</span>' + holDots(key) + '</div>';
    }
    document.getElementById('greg-grid').innerHTML = html;
  }

  function renderLun() {
    var start = M.jdToDate(M.jdeOfPhase(lunK));
    var next = M.jdToDate(M.jdeOfPhase(lunK + 1));
    var days = Math.round((next - start) / 86400000);
    var info = moonNumber(lunK);
    var label = info.n ? ('Moon ' + info.n + ' of ' + info.count + ' · ' + info.year) : 'Moon';
    document.getElementById('lun-title').textContent = label + ' · ' + fmtDay(start) + ' – ' + fmtDay(addDays(next, -1)) + ' · ' + days + ' days';
    var today = ymd(new Date());
    var html = '';
    var i;
    for (i = 0; i < start.getDay(); i++) html += '<div class="cal-cell empty"></div>';
    for (i = 0; i < days; i++) {
      var dt = addDays(new Date(start.getFullYear(), start.getMonth(), start.getDate()), i);
      var key = ymd(dt);
      var sub = (dt.getMonth() !== start.getMonth() || i === 0) ? MONTHS[dt.getMonth()].slice(0, 3) : '';
      html += '<div class="cal-cell' + (key === today ? ' today' : '') + '"><span class="num">' + dt.getDate() + '</span>' +
        (sub ? '<span class="sub">' + sub + '</span>' : '') + holDots(key) + '</div>';
    }
    document.getElementById('lun-grid').innerHTML = html;
  }

  function refreshCals() {
    holByDay = mergeYears(gregY);
    renderGreg();
    renderLun();
  }

  function goToday() {
    var now = new Date();
    gregY = now.getFullYear();
    gregM = now.getMonth();
    lunK = M.lastNewK(now);
    refreshCals();
  }

  function showPop(key, i, el) {
    var h = (holByDay[key] || [])[i];
    var pop = document.getElementById('cal-pop');
    if (!h) { pop.style.display = 'none'; return; }
    pop.innerHTML = '<strong>' + h.name + '</strong>' + (h.note || '');
    pop.style.display = 'block';
    var r = el.getBoundingClientRect();
    var left = Math.min(window.innerWidth - 260, Math.max(8, r.left));
    var top = r.bottom + 6;
    if (top + 80 > window.innerHeight) top = r.top - 80;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.classList && t.classList.contains('hol-dot')) {
      showPop(t.getAttribute('data-key'), +t.getAttribute('data-i'), t);
      e.stopPropagation();
      return;
    }
    document.getElementById('cal-pop').style.display = 'none';
  });

  document.getElementById('lun-prev').onclick = function () { lunK -= 1; refreshCals(); };
  document.getElementById('lun-next').onclick = function () { lunK += 1; refreshCals(); };
  document.getElementById('greg-prev').onclick = function () {
    gregM -= 1; if (gregM < 0) { gregM = 11; gregY -= 1; } refreshCals();
  };
  document.getElementById('greg-next').onclick = function () {
    gregM += 1; if (gregM > 11) { gregM = 0; gregY += 1; } refreshCals();
  };
  document.getElementById('cal-today').onclick = goToday;

  function renderHero() {
    var now = new Date();
    var p = M.phaseAt(now);
    drawMoon(p.phase);
    document.getElementById('phase-name').textContent = M.phaseName(p.phase);
    document.getElementById('phase-meta').textContent =
      Math.round(p.illumination * 100) + '% illuminated · ' + p.age.toFixed(1) + ' days since New Moon';
    var next = M.nextPhases(now, 4);
    document.getElementById('phase-next').innerHTML = next.map(function (x) {
      return x.type + ': ' + fmtLong(x.date);
    }).join('<br>');
  }

  function upcomingHtml() {
    var now = new Date();
    var items = [];
    M.nextPhases(now, 4).forEach(function (x) {
      items.push({ t: x.date.getTime(), html: x.type + ': ' + fmtLong(x.date) });
    });
    var map = mergeYears(now.getFullYear());
    Object.keys(map).forEach(function (k) {
      var d = fromYmd(k);
      if (d >= new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
        map[k].forEach(function (h) {
          items.push({ t: d.getTime(), html: h.name + ': ' + fmtDay(d) });
        });
      }
    });
    items.sort(function (a, b) { return a.t - b.t; });
    var seen = {};
    var out = [];
    items.forEach(function (it) {
      if (seen[it.html]) return;
      seen[it.html] = 1;
      out.push(it);
    });
    document.getElementById('upcoming-list').innerHTML = out.slice(0, 14).map(function (it) {
      return '<li>' + it.html + '</li>';
    }).join('');
  }

  function zodiac() {
    var now = new Date();
    var m = now.getMonth() + 1, d = now.getDate();
    var signs = [
      ['Capricorn', 'Dec 22 – Jan 19', m === 12 && d >= 22 || m === 1 && d <= 19],
      ['Aquarius', 'Jan 20 – Feb 18', m === 1 && d >= 20 || m === 2 && d <= 18],
      ['Pisces', 'Feb 19 – Mar 20', m === 2 && d >= 19 || m === 3 && d <= 20],
      ['Aries', 'Mar 21 – Apr 19', m === 3 && d >= 21 || m === 4 && d <= 19],
      ['Taurus', 'Apr 20 – May 20', m === 4 && d >= 20 || m === 5 && d <= 20],
      ['Gemini', 'May 21 – Jun 20', m === 5 && d >= 21 || m === 6 && d <= 20],
      ['Cancer', 'Jun 21 – Jul 22', m === 6 && d >= 21 || m === 7 && d <= 22],
      ['Leo', 'Jul 23 – Aug 22', m === 7 && d >= 23 || m === 8 && d <= 22],
      ['Virgo', 'Aug 23 – Sep 22', m === 8 && d >= 23 || m === 9 && d <= 22],
      ['Libra', 'Sep 23 – Oct 22', m === 9 && d >= 23 || m === 10 && d <= 22],
      ['Scorpio', 'Oct 23 – Nov 21', m === 10 && d >= 23 || m === 11 && d <= 21],
      ['Sagittarius', 'Nov 22 – Dec 21', m === 11 && d >= 22 || m === 12 && d <= 21]
    ];
    var s = signs.filter(function (x) { return x[2]; })[0] || signs[0];
    document.getElementById('zodiac-aside').textContent = 'Sun in ' + s[0] + ' (' + s[1] + '). Date range only, no horoscope.';
  }

  function pressureBand(hpa) {
    if (hpa >= 1022) return { id: 'high', label: 'High' };
    if (hpa >= 1008) return { id: 'avg', label: 'Average' };
    return { id: 'low', label: 'Low' };
  }

  function pressureFeel(hpa, trend) {
    var band = pressureBand(hpa);
    var t = band.id === 'high' ? 'High pressure: often clearer, more stable air.'
      : band.id === 'low' ? 'Low pressure: clouds or a front may be close; stormier air is more likely.'
      : 'Near average sea-level pressure.';
    if (trend === 'Falling') t += ' A falling barometer is what many people feel in joints, sinuses, or a headache.';
    if (trend === 'Rising') t += ' Rising pressure often follows a front and can feel clearer.';
    return t;
  }

  function applyWeather(data, name) {
    var cur = data.current || {};
    var hpa = cur.pressure_msl;
    var code = cur.weather_code;
    var trend = 'Steady';
    if (data.hourly && data.hourly.pressure_msl && data.hourly.time) {
      var times = data.hourly.time, vals = data.hourly.pressure_msl;
      var nowIso = cur.time;
      var idx = times.indexOf(nowIso);
      if (idx >= 3) {
        var delta = vals[idx] - vals[idx - 3];
        if (delta > 0.6) trend = 'Rising';
        else if (delta < -0.6) trend = 'Falling';
      }
    }
    document.getElementById('wx-place').textContent = name || 'Selected point';
    var hpaEl = document.getElementById('wx-hpa');
    var bandEl = document.getElementById('wx-band');
    var statEl = document.getElementById('wx-hpa-stat');
    statEl.classList.remove('band-high', 'band-avg', 'band-low');
    if (hpa != null) {
      var band = pressureBand(hpa);
      hpaEl.textContent = Math.round(hpa) + ' hPa';
      bandEl.hidden = false;
      bandEl.textContent = band.label;
      statEl.classList.add('band-' + band.id);
    } else {
      hpaEl.textContent = '-';
      bandEl.hidden = true;
    }
    document.getElementById('wx-trend').textContent = trend;
    document.getElementById('wx-sky').textContent = WX_CODES[code] || ('Code ' + code);
    document.getElementById('wx-feel').textContent = hpa != null ? pressureFeel(hpa, trend) : 'No pressure reading.';
  }

  function fetchWx(lat, lon, name) {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=weather_code,pressure_msl,temperature_2m&hourly=pressure_msl&forecast_days=2&timezone=auto';
    document.getElementById('wx-place').textContent = 'Loading…';
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      try { localStorage.setItem('moon_location', JSON.stringify({ lat: lat, lon: lon, name: name })); } catch (e) {}
      applyWeather(data, name);
    }).catch(function () {
      document.getElementById('wx-feel').textContent = 'Could not load Open-Meteo. Essays below still apply.';
    });
  }

  document.getElementById('wx-geo').onclick = function () {
    if (!navigator.geolocation) {
      document.getElementById('wx-feel').textContent = 'Geolocation is not available. Search a city.';
      return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      fetchWx(pos.coords.latitude, pos.coords.longitude, 'Your location');
    }, function () {
      document.getElementById('wx-feel').textContent = 'Location blocked. Search a city instead.';
    });
  };

  document.getElementById('wx-go').onclick = function () {
    var q = document.getElementById('wx-q').value.trim();
    if (!q) return;
    fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=1&language=en&format=json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data.results || !data.results[0]) {
          document.getElementById('wx-feel').textContent = 'No city match.';
          return;
        }
        var c = data.results[0];
        var name = c.name + (c.admin1 ? ', ' + c.admin1 : '') + (c.country ? ', ' + c.country : '');
        fetchWx(c.latitude, c.longitude, name);
      }).catch(function () {
        document.getElementById('wx-feel').textContent = 'City search failed.';
      });
  };

  renderHero();
  goToday();
  upcomingHtml();
  if (CFG.zodiac) zodiac(); else document.getElementById('zodiac-panel').hidden = true;
  try {
    var saved = JSON.parse(localStorage.getItem('moon_location') || 'null');
    if (saved && saved.lat) fetchWx(saved.lat, saved.lon, saved.name);
  } catch (e) {}
})();
