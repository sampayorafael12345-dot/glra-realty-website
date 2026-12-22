/* ============================================================================
   Arthaland film: five addresses, one full-screen moving shot each.
   ----------------------------------------------------------------------------
   Scroll chooses WHICH shot is on screen; it never drives the frames. Each shot
   is one seamless loop that plays by itself, so there is always movement.
     opening   a reel cut from all five, with the title
     5 x shot  the building, its facts, and where it stands on the map
     closing   the reel again, with the enquiry
   Only the shot on screen is downloaded first; the next one starts once that
   can play through. Until a shot is really playing (slow line, busy machine,
   iPhone low power mode) its still drifts slowly in its place, and play() is
   tried again on every touch and by a once-a-second check.
   Files: <name>-<day|night>[-p|-s].mp4  (-p = 3:4 crop for upright phones, -s = lighter, for slow lines).
   With reduced motion, or if anything is missing, the page keeps its static
   wall of five (the section never mounts).
   Map data: coastline (c) Natural Earth (public domain).
   ========================================================================== */
(function () {
  'use strict';
  var root = document.getElementById('journey');
  var MAP = window.PH_MAP;
  if (!root || !MAP || !window.requestAnimationFrame) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var dataEl = document.getElementById('journey-data');
  var B = [];
  try { B = JSON.parse(dataEl ? dataEl.textContent : '[]'); } catch (e) { return; }
  if (!B.length) return;
  var VDIR = root.getAttribute('data-video') || '/video/arthaland/f/';
  var VVER = root.getAttribute('data-v') || '1';
  var upright = matchMedia('(max-width: 1024px) and (orientation: portrait)');
  var touch = matchMedia('(hover: none) and (pointer: coarse)');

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

  /* ── Scenes, in screens of scrolling ─────────────────────────────── */
  var S = [{ id: 'reel', len: 0.9 }];
  B.forEach(function (b) { S.push({ id: b.id, b: b, len: 1.35 }); });
  S.push({ id: 'reel', len: 0.9, end: true });
  var total = 0;
  S.forEach(function (s) { s.a = total; total += s.len; s.z = total; });

  /* ── DOM ───────────────────────────────────────────────────────────── */
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var stage = el('div', 'aj-stage'), vids = el('div', 'aj-vids'), veil = el('div', 'aj-veil'), copy = el('div', 'aj-copy');
  S.forEach(function (s, n) {
    var b = s.b;
    if (b) {
      s.copy = el('article', 'aj-card');
      s.copy.style.setProperty('--ac', b.accent);
      s.copy.innerHTML =
        '<span class="aj-where">' + b.where + '</span>' +
        '<p class="aj-name ' + (b.font || '') + '" role="heading" aria-level="2">' + b.name + '</p>' +
        '<p class="aj-line">' + b.line + '</p>' +
        '<div class="aj-facts">' + b.facts.map(function (f) { return '<span>' + f + '</span>'; }).join('') + '</div>' +
        '<a class="aj-go" href="' + b.href + '">Explore ' + b.name + ' <em aria-hidden="true">&rarr;</em></a>' +
        '<small class="aj-note">' + b.note + '</small>';
    } else {
      s.copy = el('div', 'aj-cap', root.getAttribute(s.end ? 'data-outro' : 'data-intro') || '');
    }
    copy.appendChild(s.copy);
  });

  var loc = el('div', 'aj-loc');
  loc.setAttribute('aria-hidden', 'true');
  loc.innerHTML = '<svg viewBox="0 0 ' + MAP.w + ' ' + MAP.h + '"><path class="aj-land" d="' + MAP.d + '"/>' +
    B.map(function (b, i) {
      if (!i) return '';
      var p = MAP.pins[B[i - 1].id], q = MAP.pins[b.id];
      return '<line class="aj-route" x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '"/>';
    }).join('') + '<g class="aj-here"><circle class="aj-ring" r="46"/><circle class="aj-pin" r="24"/></g></svg><span></span>';
  var here = loc.querySelector('.aj-here'), locTx = loc.querySelector('span'), routes = loc.querySelectorAll('.aj-route');

  var rail = el('nav', 'aj-rail'); rail.setAttribute('aria-label', 'Jump to a building');
  var dots = B.map(function (b, i) {
    var d = el('button', 'aj-dot', '<i></i><span>' + b.name + '</span>');
    d.type = 'button'; d.style.setProperty('--ac', b.accent); d.setAttribute('aria-label', 'Go to ' + b.name);
    d.addEventListener('click', function () { scrollTo({ top: top0 + (S[i + 1].a + 0.35) * innerHeight, behavior: 'smooth' }); });
    rail.appendChild(d); return d;
  });
  var toggle = el('div', 'aj-mode');
  toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', 'Time of day');
  toggle.innerHTML = '<button type="button" data-m="day"><i class="fas fa-sun" aria-hidden="true"></i> Day</button>' +
                     '<button type="button" data-m="night"><i class="fas fa-moon" aria-hidden="true"></i> Night</button>';
  toggle.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    mode = t.getAttribute('data-m');
    try { localStorage.setItem('arthMode', mode); } catch (x) {}
    paintMode(); show();
  });
  function paintMode() {
    root.setAttribute('data-mode', mode);
    toggle.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === mode)); });
  }
  var bar = el('div', 'aj-bar', '<span></span>'), fill = bar.firstChild;
  var hint = el('div', 'aj-hint', '<span>Scroll</span><i aria-hidden="true"></i>');
  [vids, veil, copy, loc, rail, toggle, bar, hint].forEach(function (n) { stage.appendChild(n); });
  var pin = el('div', 'aj-pinwrap'); pin.appendChild(stage); root.appendChild(pin);
  document.documentElement.classList.add('aj-on');

  /* ── Shots ─────────────────────────────────────────────────────────── */
  // A slow line gets the 1280 files; so does everyone once a shot has had to stop and wait twice.
  var net = navigator.connection || {}, stalls = 0;
  var slow = !!net.saveData || /2g|3g/.test(net.effectiveType || '');
  var shots = {}, cur = null, onScreen = true, layer = 0;
  function shot(id) {
    var name = id + '-' + mode, p = upright.matches ? '-p' : '', key = name + p, s = shots[key];
    if (s) return s;
    var w = el('div', 'aj-clip'), img = el('img');
    img.alt = ''; img.decoding = 'async'; img.src = VDIR + key + '.webp?v=' + VVER;
    w.appendChild(img); vids.appendChild(w);
    return (shots[key] = { key: key, name: name, p: p, el: w, v: null });
  }
  function src(s) { return VDIR + s.name + (s.p || (slow || touch.matches ? '-s' : '')) + '.mp4?v=' + VVER; }
  function fetchShot(s) {
    if (s.v) return;
    var v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('disablepictureinpicture', '');
    v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    // shown only once pictures are really moving
    v.addEventListener('timeupdate', function t() { if (v.currentTime > 0.04) { s.el.classList.add('live'); v.removeEventListener('timeupdate', t); } });
    v.addEventListener('waiting', function () {            // only when the line ran dry, not a busy processor
      var n = v.buffered.length, have = n ? v.buffered.end(n - 1) : 0;
      if (s === cur && v.currentTime > 0.5 && have < v.duration - 0.5 && have - v.currentTime < 0.5 && ++stalls >= 2) slow = true;
    });
    v.addEventListener('canplaythrough', function () { s.full = true; if (s === cur) ahead(); });
    v.addEventListener('error', function () {
      if (s.v !== v) return;
      s.el.classList.remove('live'); v.remove(); s.v = null;
      s.fails = (s.fails || 0) + 1;                     // the once-a-second check tries again
    });
    s.v = v; v.src = src(s); s.el.appendChild(v);
    s.since = Date.now();
  }
  function play(s) { if (!s.v || !onScreen || document.hidden) return; var r = s.v.play(); if (r && r.catch) r.catch(function () {}); }
  function ahead() {                       // the next scene, once the current one is safe
    var n = S[Math.min(S.length - 1, at + 1)]; if (n) fetchShot(shot(n.id));
  }
  function drop(s) {
    if (s.v) { s.v.pause(); s.v.removeAttribute('src'); s.v.load(); s.v.remove(); s.v = null; }
    s.el.remove(); delete shots[s.key];
  }

  /* ── Which scene is on ─────────────────────────────────────────────── */
  var at = -1, top0 = 0;
  function show() {
    var sc = S[at], s = shot(sc.id), prev = cur;
    if (s !== prev) {
      cur = s; s.shown = Date.now();
      s.el.style.zIndex = ++layer;         // newest on top, fades in over the last one
      void s.el.offsetWidth;
      s.el.classList.add('on');
      if (prev) setTimeout(function () { if (cur !== prev) { prev.el.classList.remove('on'); if (prev.v) prev.v.pause(); } }, 750);
    }
    fetchShot(s); play(s);
    if (s.full) ahead();
    // keep the scenes on either side, let the rest go
    var keep = {}; [at - 1, at, at + 1].forEach(function (n) { if (S[n]) keep[S[n].id + '-' + mode] = 1; });
    setTimeout(function () { Object.keys(shots).forEach(function (k) { var x = shots[k]; if (x !== cur && x !== prev && !keep[x.name]) drop(x); }); }, 900);
  }
  function scene(n) {
    at = n; show();
    S.forEach(function (s, j) {
      s.copy.classList.toggle('on', j === n);
      if (j === n) s.copy.removeAttribute('inert'); else s.copy.setAttribute('inert', '');
    });
    var b = S[n].b, i = n - 1;
    stage.classList.toggle('has-b', !!b);
    dots.forEach(function (d, j) { d.classList.toggle('on', j === i); d.classList.toggle('done', j < i); });
    routes.forEach(function (r, j) { r.classList.toggle('on', !!b && j < i); });
    if (b) {
      loc.style.setProperty('--ac', b.accent);
      var p = MAP.pins[b.id]; here.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
      locTx.innerHTML = '<b>' + (i + 1) + ' of ' + B.length + '</b>' + (i ? hop(i) : b.city);
    }
  }
  function hop(i) {
    var a = B[i - 1].ll, b = B[i].ll, R = 6371, r = Math.PI / 180;
    var d = 2 * R * Math.asin(Math.sqrt(Math.pow(Math.sin((b[0] - a[0]) * r / 2), 2) +
      Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin((b[1] - a[1]) * r / 2), 2)));
    return (d < 1 ? Math.round(d * 1000 / 50) * 50 + ' m' : (d < 20 ? d.toFixed(1) : Math.round(d)) + ' km') + ' from ' + B[i - 1].name;
  }

  /* ── Scroll and size ──────────────────────────────────────────────── */
  function navBottom() {
    var n = document.getElementById('navbar'); if (!n) return 0;
    var c = getComputedStyle(n);
    if (c.position !== 'sticky' && c.position !== 'fixed') return 0;
    return Math.max(0, Math.round(n.offsetHeight + (parseFloat(c.top) || 0)));
  }
  function measure() {
    root.style.setProperty('--aj-top', navBottom() + 'px');
    root.style.height = Math.round((total + 1) * innerHeight) + 'px';
    top0 = root.getBoundingClientRect().top + scrollY;
  }
  var queued = false;
  function onScroll() { if (!queued) { queued = true; requestAnimationFrame(tick); } }
  function tick() {
    queued = false;
    var t = Math.max(0, Math.min(total - 1e-4, (scrollY - top0) / innerHeight)), n = 0;
    while (n < S.length - 1 && t >= S[n].z) n++;
    fill.style.transform = 'scaleX(' + (t / total) + ')';
    stage.classList.toggle('moved', t > 0.2);
    if (n !== at) scene(n);
  }
  var lastW = innerWidth;
  addEventListener('resize', function () {
    if (touch.matches && innerWidth === lastW) return;      // phone address bar only
    lastW = innerWidth; measure(); tick(); show();
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('load', function () { measure(); onScroll(); });
  function onOff() { if (!cur) return; if (onScreen && !document.hidden) play(cur); else if (cur.v) cur.v.pause(); }
  document.addEventListener('visibilitychange', onOff);
  addEventListener('pageshow', onOff);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; onOff(); }).observe(pin);
  // A browser that refused to start by itself will after a touch, click or key.
  ['touchend', 'pointerup', 'keydown'].forEach(function (n) { addEventListener(n, function () { if (cur && cur.v && cur.v.paused) play(cur); }, { passive: true }); });
  setInterval(function () {
    if (!cur || !onScreen || document.hidden) return;
    if (!cur.v) { if ((cur.fails || 0) < 4) { fetchShot(cur); play(cur); } return; }
    if (!cur.v.paused && cur.el.classList.contains('live')) return;
    // on screen for 4 s and still not moving for want of data: take the light file
    if (!slow && !cur.p && !cur.v.paused && cur.v.readyState < 3 && Date.now() - Math.max(cur.since, cur.shown || 0) > 4000) {
      slow = true; var old = cur.v; cur.v = null; old.pause(); old.removeAttribute('src'); old.load(); old.remove();
      fetchShot(cur);
    }
    play(cur);
  }, 1000);

  paintMode(); measure(); tick();
})();
