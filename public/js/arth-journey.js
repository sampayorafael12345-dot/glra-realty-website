/* ============================================================================
   Arthaland journey: a scroll-driven film across the five addresses.
   ----------------------------------------------------------------------------
   Scroll is the playhead. The film is a timeline of parts, each measured in
   viewport heights of scrolling:
     intro   the Philippines, five pins light up
     travel  the map flies from the last address to the next one
     rise    video: the street map of the site rises into the building
     sig     video: the building's own camera move, with its facts
     out     the video lets go and the map takes over again
     outro   all five pins, and the enquiry
   Videos are fetched whole as Blobs, so seeking works on any host, and only
   the clips near the playhead are loaded. Day and night are two sets of the
   same clips; the switch keeps the playhead where it is.
   With reduced motion, or if anything is missing, the page keeps its static
   wall of five (the section never mounts).
   Map data: coastline (c) Natural Earth (public domain); street maps inside
   the videos (c) OpenStreetMap contributors.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.getElementById('journey');
  var MAP = window.PH_MAP;
  if (!root || !MAP || !window.fetch || !window.requestAnimationFrame) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var dataEl = document.getElementById('journey-data');
  var B = [];
  try { B = JSON.parse(dataEl ? dataEl.textContent : '[]'); } catch (e) { return; }
  if (!B.length) return;
  var VDIR = root.getAttribute('data-video') || '/video/arthaland/';
  var VVER = root.getAttribute('data-v') || '1';
  var small = matchMedia('(max-width: 860px), (hover: none) and (pointer: coarse)');
  var phone = function () { return small.matches; };

  /* ── Day or night ─────────────────────────────────────────────────── */
  function initialMode() {
    try {
      var m = localStorage.getItem('arthMode');
      if (m === 'day' || m === 'night') return m;
      var site = localStorage.getItem('darkMode');
      if (site === 'false') return 'day';
      if (site === 'true') return 'night';
    } catch (e) {}
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
  }
  var mode = initialMode();

  /* ── Timeline ──────────────────────────────────────────────────────── */
  // card: the clean street map of the address, with the name; rise: the
  // tower grows out of the city; sig: the building's own camera move + facts.
  var W = { intro: 1.0, card: 0.8, rise: 1.0, sig: 1.6, outro: 1.0 };
  var parts = [], total = 0;
  function add(kind, i, w) { w = w || W[kind]; parts.push({ kind: kind, i: i, a: total, b: total + w }); total += w; }
  add('intro', -1);
  B.forEach(function (b, i) { add('card', i); add('rise', i, W.rise * (b.riseW || 1)); add('sig', i, W.sig * (b.sigW || 1)); });
  add('outro', -1);

  /* ── DOM ───────────────────────────────────────────────────────────── */
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var stage = el('div', 'aj-stage');
  var mapBox = el('div', 'aj-map');
  var NS = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + MAP.w + ' ' + MAP.h);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', MAP.w); svg.setAttribute('height', MAP.h);
  svg.innerHTML = '<path class="aj-land" d="' + MAP.d + '"/><g class="aj-routes"></g><g class="aj-pins"></g>';
  mapBox.appendChild(svg);
  var gRoutes = svg.querySelector('.aj-routes'), gPins = svg.querySelector('.aj-pins');
  var pinEls = [], routeEls = [];
  B.forEach(function (b, i) {
    var p = MAP.pins[b.id];
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 5);
    c.setAttribute('class', 'aj-pin');
    gPins.appendChild(c); pinEls.push(c);
    if (i > 0) {
      var q = MAP.pins[B[i - 1].id], l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', q[0]); l.setAttribute('y1', q[1]); l.setAttribute('x2', p[0]); l.setAttribute('y2', p[1]);
      l.setAttribute('class', 'aj-route'); l.setAttribute('pathLength', '1');
      gRoutes.appendChild(l); routeEls.push(l);
    } else routeEls.push(null);
  });
  var labels = el('div', 'aj-labels');
  var labelEls = B.map(function (b, i) {
    var s = el('span', 'aj-label', (i > 0 && B[i - 1].city === b.city) ? '' : b.city);
    labels.appendChild(s); return s;
  });
  var cardsBox = el('div', 'aj-mapcards');
  var mapCards = B.map(function (b) { var m = el('img', 'aj-mapcard'); m.alt = ''; m.decoding = 'async'; cardsBox.appendChild(m); return m; });
  function setMapCard(i) { var u = VDIR + B[i].id + '-map-' + mode + '.webp?v=' + VVER; if (mapCards[i].getAttribute('src') !== u) mapCards[i].src = u; }
  var vids = el('div', 'aj-vids');
  var veil = el('div', 'aj-veil');
  var copy = el('div', 'aj-copy');
  var cap = el('div', 'aj-cap');           // travel and intro captions
  var cards = B.map(function (b) {
    var c = el('article', 'aj-card');
    c.style.setProperty('--ac', b.accent);
    c.innerHTML =
      '<span class="aj-where">' + b.where + '</span>' +
      '<p class="aj-name ' + (b.font || '') + '" role="heading" aria-level="2">' + b.name + '</p>' +
      '<p class="aj-line">' + b.line + '</p>' +
      '<div class="aj-facts">' + b.facts.map(function (f) { return '<span>' + f + '</span>'; }).join('') + '</div>' +
      '<a class="aj-go" href="' + b.href + '">Explore ' + b.name + ' <em aria-hidden="true">&rarr;</em></a>' +
      '<small class="aj-note">' + b.note + '</small>';
    copy.appendChild(c); return c;
  });
  var nameplates = B.map(function (b) {
    var n = el('div', 'aj-plate ' + (b.font || ''), b.name);
    n.style.setProperty('--ac', b.accent);
    copy.appendChild(n); return n;
  });
  var rail = el('nav', 'aj-rail'); rail.setAttribute('aria-label', 'Jump to a building');
  var dots = B.map(function (b, i) {
    var d = el('button', 'aj-dot', '<i></i><span>' + b.name + '</span>');
    d.type = 'button'; d.style.setProperty('--ac', b.accent); d.setAttribute('aria-label', 'Go to ' + b.name);
    d.addEventListener('click', function () { jump(i); });
    rail.appendChild(d); return d;
  });
  var toggle = el('div', 'aj-mode');
  toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', 'Time of day');
  toggle.innerHTML = '<button type="button" data-m="day"><i class="fas fa-sun" aria-hidden="true"></i> Day</button>' +
                     '<button type="button" data-m="night"><i class="fas fa-moon" aria-hidden="true"></i> Night</button>';
  toggle.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (t) setMode(t.getAttribute('data-m'), true);
  });
  var bar = el('div', 'aj-bar', '<span></span>');
  var hint = el('div', 'aj-hint', '<span>Scroll to travel</span><i aria-hidden="true"></i>');
  stage.appendChild(mapBox); stage.appendChild(labels); stage.appendChild(cardsBox); stage.appendChild(vids); stage.appendChild(veil);
  stage.appendChild(copy); stage.appendChild(cap); stage.appendChild(rail); stage.appendChild(toggle);
  stage.appendChild(bar); stage.appendChild(hint);
  var pinWrap = el('div', 'aj-pinwrap'); pinWrap.appendChild(stage);
  root.appendChild(pinWrap);
  document.documentElement.classList.add('aj-on');

  /* ── Clips: one slot per building and kind; each mode has its own file ─ */
  var clips = {};      // key "i:rise" / "i:sig"
  B.forEach(function (b, i) {
    ['rise', 'sig'].forEach(function (k) {
      var wrap = el('div', 'aj-clip');
      var img = el('img'); img.alt = ''; img.decoding = 'async';
      wrap.appendChild(img); vids.appendChild(wrap);
      clips[i + ':' + k] = { i: i, k: k, wrap: wrap, img: img, video: null, url: null, loading: null, cur: 0, dur: 10 };
    });
  });
  function file(c, m) { return VDIR + B[c.i].id + '-' + c.k + '-' + m + (phone() ? '-m' : '') + '.mp4?v=' + VVER; }
  function poster(c, m) { return VDIR + B[c.i].id + '-' + c.k + '-' + m + '.webp?v=' + VVER; }
  function setPoster(c) { var p = poster(c, mode); if (c.img.getAttribute('src') !== p) c.img.src = p; }
  function load(c) {
    var url = file(c, mode);
    if (c.url === url && (c.video || c.loading)) return;
    c.url = url;
    var my = c.loading = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(function (blob) {
        if (c.loading !== my) return;            // the mode changed while this was on its way
        var v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.src = URL.createObjectURL(blob);
        v.addEventListener('loadedmetadata', function () { c.dur = v.duration || 10; v.currentTime = Math.min(c.cur, c.dur - 0.05); });
        v.addEventListener('seeked', function () { v.classList.add('ready'); }, { once: true });
        if (c.video) { URL.revokeObjectURL(c.video.src); c.video.remove(); }
        c.video = v; c.loading = null; c.wrap.appendChild(v);
        primeOne(v);
      })
      .catch(function () { if (c.loading === my) c.loading = null; });
  }
  // iOS does not paint a muted video that has never played; a play/pause on
  // the first touch fixes it.
  var touched = false;
  function primeOne(v) { if (!touched) return; var p = v.play(); if (p && p.then) p.then(function () { v.pause(); }).catch(function () {}); }
  addEventListener('touchstart', function () {
    if (touched) return; touched = true;
    Object.keys(clips).forEach(function (k) { if (clips[k].video) primeOne(clips[k].video); });
  }, { passive: true, once: true });

  function setMode(m, user) {
    if (m !== 'day' && m !== 'night') return;
    mode = m;
    root.setAttribute('data-mode', m);
    toggle.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === m)); });
    if (user) { try { localStorage.setItem('arthMode', m); } catch (e) {} }
    Object.keys(clips).forEach(function (k) {
      var c = clips[k];
      if (c.img.getAttribute('src')) setPoster(c);
      if (mapCards[c.i].getAttribute('src')) setMapCard(c.i);
      if (c.video) { c.video.classList.remove('ready'); c.video.style.visibility = 'hidden'; }
      c.url = null;
    });
    need();
  }

  /* ── The country map (intro and outro only) ───────────────────────── */
  var vw = innerWidth, vh = innerHeight, sectionTop = 0, navH = 0, lastView = null;
  var COUNTRY = { x: MAP.w * 0.5, y: MAP.h * 0.5, z: 1 };
  function fitZ() { return Math.min(vw / MAP.w, vh / MAP.h) * 0.92; }
  function place(v) {
    lastView = v;
    var k = fitZ() * v.z;
    svg.style.transform = 'translate(' + (vw / 2 - v.x * k) + 'px,' + (vh / 2 - v.y * k) + 'px) scale(' + k + ')';
    svg.style.setProperty('--k', k);
    var placed = [];
    B.forEach(function (b, i) {
      var p = MAP.pins[b.id], x = vw / 2 + (p[0] - v.x) * k, y = vh / 2 + (p[1] - v.y) * k;
      var clash = placed.some(function (q) { return Math.abs(q[1] - y) < 18 && Math.abs(q[0] - x) < 120; });
      if (!clash && labelEls[i].textContent) placed.push([x, y]);
      labelEls[i].style.visibility = clash ? 'hidden' : '';
      labelEls[i].style.transform = 'translate(' + x + 'px,' + y + 'px)';
    });
  }

  /* ── The frame: where the playhead is, what shows ──────────────────── */
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var ss = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var playhead = 0, active = null;
  function partAt(t) { for (var i = 0; i < parts.length; i++) if (t < parts[i].b) return parts[i]; return parts[parts.length - 1]; }
  function need() {                     // load the clips of the building in view and the next one
    var p = partAt(playhead), i = Math.max(0, p.i);
    if (p.kind === 'outro') i = B.length - 1;
    [i, i + 1].forEach(function (j) {
      if (j >= B.length) return;
      setMapCard(j);
      ['rise', 'sig'].forEach(function (k) { var c = clips[j + ':' + k]; setPoster(c); load(c); });
    });
  }
  var lastNeed = -1;
  function frame() {
    var p = partAt(playhead), u = clamp((playhead - p.a) / (p.b - p.a), 0, 1);
    var i = p.i, show = null, mapOn = 0, label = 0, cardO = -1, cardI = -1, under = null;
    var capText = '', capOn = 0;
    function capFor(j) {
      return '<span class="aj-k">' + (j + 1) + ' of ' + B.length + '</span>' +
        '<span class="aj-n ' + (B[j].font || '') + '">' + B[j].name + '</span>' +
        '<i>' + B[j].where + '</i>' + (j > 0 ? '<em>' + hop(j) + '</em>' : '');
    }
    if (p.kind === 'intro') {
      mapOn = 1 - ss(.6, .74, u); label = mapOn;
      capText = root.getAttribute('data-intro') || ''; capOn = 1 - ss(.5, .64, u);
      cardI = 0; cardO = ss(.72, .88, u);                    // dip: the country goes, then the street map comes
    } else if (p.kind === 'card') {
      cardI = i; cardO = 1;
      if (i > 0) {                                          // dip: the last shot goes, then the map comes
        under = { c: clips[(i - 1) + ':sig'], o: 1 - ss(0, .22, u) };
        cardO = ss(.18, .36, u);
      }
      capText = capFor(i); capOn = ss(.2, .36, u) * (1 - ss(.58, .7, u));
      show = { c: clips[i + ':rise'], t: 0, o: ss(.72, .92, u) };
    } else if (p.kind === 'rise') {
      show = { c: clips[i + ':rise'], t: u, o: 1 };
    } else if (p.kind === 'sig') {
      show = { c: clips[i + ':sig'], t: u, o: 1 };
    } else if (p.kind === 'outro') {
      mapOn = ss(.22, .45, u); label = ss(.35, .6, u);
      under = { c: clips[(B.length - 1) + ':sig'], o: 1 - ss(0, .25, u) };
      capText = root.getAttribute('data-outro') || ''; capOn = ss(.4, .65, u);
    }
    var view = COUNTRY;
    place(view);
    mapBox.style.opacity = mapOn;
    mapCards.forEach(function (m, j) { m.style.opacity = j === cardI ? Math.max(0, cardO) : 0; });
    labels.style.opacity = label;
    // pins: lit once reached, the current one pulses
    var reached = p.kind === 'intro' ? Math.floor(u * 6) - 1 : (p.kind === 'outro' ? B.length : i);
    pinEls.forEach(function (c, j) {
      var lit = p.kind === 'intro' ? j <= reached : true;
      c.classList.toggle('lit', lit); c.classList.toggle('now', false);
    });
    routeEls.forEach(function (l, j) {
      if (!l) return;
      var d = p.kind === 'outro' ? ss(.45, .85, u) : 0;
      l.style.strokeDashoffset = String(1 - d);
    });
    // clips
    Object.keys(clips).forEach(function (k) {
      var c = clips[k], on = show && show.c === c, un = under && under.c === c;
      c.wrap.style.opacity = on ? show.o : (un ? under.o : 0);
      c.wrap.style.zIndex = on ? 2 : 1;
      c.wrap.classList.toggle('on', (!!on && show.o > 0) || (!!un && under.o > 0));
      if (on) c.target = show.t;
      if (un) c.target = 1;
    });
    active = show ? show.c : null;
    // copy
    nameplates.forEach(function (n, j) {
      var o = 0;
      if (j === i && p.kind === 'rise') o = ss(.55, .75, u);
      if (j === i && p.kind === 'sig') o = 1 - ss(.05, .25, u);
      n.style.opacity = o; n.style.transform = 'translate(-50%,' + (12 * (1 - o)) + 'px)';
    });
    cards.forEach(function (c, j) {
      var o = (j === i && p.kind === 'sig') ? ss(.15, .32, u) * (1 - ss(.92, 1, u)) : 0;
      c.style.opacity = o; c.style.transform = 'translateY(' + (18 * (1 - o)) + 'px)';
      c.style.pointerEvents = o > .5 ? 'auto' : 'none';
      c.setAttribute('aria-hidden', o > .5 ? 'false' : 'true');
    });
    if (cap.getAttribute('data-t') !== capText) { cap.innerHTML = capText; cap.setAttribute('data-t', capText); }
    cap.style.opacity = capOn;
    veil.style.opacity = (p.kind === 'sig') ? ss(.15, .32, u) * (1 - ss(.92, 1, u)) : 0;
    var cur = p.kind === 'intro' ? -1 : (p.kind === 'outro' ? B.length : i);
    dots.forEach(function (d, j) { d.classList.toggle('on', j === cur); d.classList.toggle('done', j < cur); });
    bar.firstChild.style.transform = 'scaleX(' + (playhead / total) + ')';
    hint.style.opacity = playhead < .25 ? 1 : 0;
    var key = (p.kind === 'outro' ? B.length - 1 : Math.max(0, i));
    if (key !== lastNeed) { lastNeed = key; need(); }
  }
  function hop(i) {
    var a = B[i - 1].ll, b = B[i].ll, R = 6371, r = Math.PI / 180;
    var d = 2 * R * Math.asin(Math.sqrt(Math.pow(Math.sin((b[0] - a[0]) * r / 2), 2) +
      Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin((b[1] - a[1]) * r / 2), 2)));
    return d < 1 ? Math.round(d * 1000 / 50) * 50 + ' m away' : (d < 20 ? d.toFixed(1) : Math.round(d)) + ' km away';
  }

  /* ── Scrubbing ────────────────────────────────────────────────────── */
  function tick() {
    raf = 0;
    var c = active;
    if (c && c.video && c.video.readyState >= 1) {
      var v = c.video, want = clamp(c.target || 0, 0, 1) * (c.dur - 0.06);
      c.cur += (want - c.cur) * 0.35;
      if (Math.abs(want - c.cur) < 0.01) c.cur = want;
      if (!v.seeking && Math.abs(v.currentTime - c.cur) > (phone() ? 0.05 : 0.02)) v.currentTime = c.cur;
      if (v.classList.contains('ready')) v.style.visibility = '';
      if (Math.abs(want - c.cur) > 0.001 || v.seeking) schedule();
    }
  }
  var raf = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(tick); }

  /* ── Scroll and size ──────────────────────────────────────────────── */
  // The site's navbar stays stuck to the top; the stage sits just under it.
  function navBottom() {
    var n = document.getElementById('navbar');
    if (!n) return 0;
    var cs = getComputedStyle(n);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') return 0;
    return Math.max(0, Math.round(n.getBoundingClientRect().bottom));
  }
  function measure() {
    navH = navBottom();
    vw = innerWidth; vh = innerHeight - navH;
    root.style.setProperty('--aj-top', navH + 'px');
    root.style.height = (total * innerHeight + innerHeight) + 'px';
    sectionTop = root.getBoundingClientRect().top + scrollY;
  }
  var inView = false;
  function onScroll() {
    var y = scrollY - sectionTop;
    playhead = clamp(y / innerHeight, 0, total - 1e-4);
    inView = y > -innerHeight && y < (total + 1) * innerHeight;
    if (!inView) return;
    frame(); schedule();
  }
  function jump(i) {
    var p = parts.filter(function (x) { return x.kind === 'rise' && x.i === i; })[0];
    if (!p) return;
    scrollTo({ top: sectionTop + (p.a + 0.02) * innerHeight, behavior: 'smooth' });
  }
  var lastW = vw;
  addEventListener('resize', function () {
    if (small.matches && innerWidth === lastW) { vh = innerHeight - navH; place(lastView || COUNTRY); return; }  // URL bar only
    lastW = innerWidth; measure(); onScroll();
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('load', function () { measure(); onScroll(); });
  setMode(mode, false);
  measure(); onScroll();
})();
