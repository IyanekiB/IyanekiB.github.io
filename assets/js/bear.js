/* The bear, off the home screen and into the margin.

   Optional and self-contained. To remove it: delete this file, its
   <script> tag on each page, and the "The bear" block in terminal.css.

   It listens for the "ink" events terminal.js sends after a command,
   and adds /bear through window.ink. Purely decorative, so it is
   hidden from assistive technology and does nothing at all under
   reduced motion except sit there. */

(function () {
  'use strict';

  var HEAD = 'M2 0h3v2H2zM11 0h3v2h-3zM1 2h14v8H1zM3 10h10v1H3z';
  var NOSE = 'M7 7h2v1.5H7z';
  /* the eyes are holes in the head, so a face is just which holes */
  var FACES = {
    open:   'M4 4h2v2H4zM10 4h2v2h-2z',
    shut:   'M4 5.1h2v.7H4zM10 5.1h2v.7h-2z',
    unsure: 'M4 3.4h2v2.8H4zM10 4.7h2v1.2h-2z'
  };
  var KEY = 'ink.bear';
  var IDLE = 45000;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var shape = document.getElementById('bear');      /* home already has one */
  var home = !!shape;
  var pal = null, art = null, say = null;
  var asleep = false, idle = null, revert = null;

  function hidden() {
    try { return localStorage.getItem(KEY) === 'off'; } catch (e) { return false; }
  }

  function face(name) { shape.setAttribute('d', HEAD + FACES[name] + NOSE); }

  function build() {
    pal = document.createElement('div');
    pal.className = 'pal';
    pal.setAttribute('aria-hidden', 'true');
    var sides = '';
    for (var i = 1; i <= 8; i++) {
      sides += '<use href="#bear" x="' + (i * 0.15) + '" y="' + (i * 0.15) + '"/>';
    }
    /* static art of ours, no input involved */
    pal.innerHTML =
      '<span class="pal-say"></span>' +
      '<svg viewBox="0 0 17.2 12.2" focusable="false"><defs>' +
        '<path id="bear" fill-rule="evenodd"/>' +
        '<linearGradient id="g-pal" x1="0" y1="0" x2="0.75" y2="1">' +
          '<stop offset="0" stop-color="var(--t-a1)"/><stop offset="1" stop-color="var(--t-a2)"/>' +
        '</linearGradient></defs>' +
        '<g fill="var(--t-depth)">' + sides + '</g>' +
        '<use href="#bear" fill="url(#g-pal)"/></svg>';
    document.body.appendChild(pal);
    shape = pal.querySelector('#bear');
    face('open');
  }

  /* In the left margin when there is one, in the footer when not.
     Measured rather than guessed from a breakpoint: the projects page
     has a wider column than the rest and runs out of margin sooner. */
  function place() {
    if (home || !pal) return;
    var doc = document.querySelector('.doc');
    var foot = document.querySelector('.foot');
    var room = doc ? doc.getBoundingClientRect().left : 0;
    var floats = room >= 104;
    pal.classList.toggle('pal-foot', !floats);
    var parent = floats || !foot ? document.body : foot;
    if (pal.parentNode !== parent) parent.appendChild(pal);
  }

  function hop() {
    if (calm || !art || !art.animate) return;
    art.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-28%)' },
       { transform: 'translateY(0)' }, { transform: 'translateY(-10%)' }, { transform: 'translateY(0)' }],
      { duration: 520, easing: 'ease-out' });
  }

  function show(name, text, ms) {
    clearTimeout(revert);
    face(name);
    if (say) say.textContent = text || '';
    if (ms) revert = setTimeout(function () { face('open'); if (say) say.textContent = ''; }, ms);
  }

  function wake() {
    clearTimeout(idle);
    idle = setTimeout(function () { asleep = true; show('shut', 'zzz'); }, IDLE);
    if (!asleep) return;
    asleep = false;
    show('open');
  }

  function blink() {
    if (!asleep && !document.hidden && shape.getAttribute('d').indexOf(FACES.open) > -1) {
      face('shut');
      setTimeout(function () {
        if (!asleep && shape.getAttribute('d').indexOf(FACES.shut) > -1) face('open');
      }, 130);
    }
    setTimeout(blink, 2600 + Math.random() * 4200);
  }

  function start() {
    if (!home) {
      if (hidden()) return;
      build();
      place();
      window.addEventListener('resize', place);
      if (document.fonts) document.fonts.ready.then(place);
      say = pal.querySelector('.pal-say');
    }
    art = home ? document.querySelector('.mark') : pal.querySelector('svg');
    if (calm) return;
    art.addEventListener('click', hop);
    ['pointermove', 'pointerdown', 'keydown', 'scroll'].forEach(function (t) {
      window.addEventListener(t, wake, { passive: true });
    });
    wake();
    setTimeout(blink, 2200);
  }

  document.addEventListener('ink', function (e) {
    if (!art || calm) return;
    if (e.detail === 'unknown') show('unsure', '?', 1800);
    else hop();
  });

  if (window.ink) window.ink.add('bear', {
    d: 'Hide or show the bear',
    run: function () {
      var hide = !hidden();
      try { localStorage.setItem(KEY, hide ? 'off' : 'on'); } catch (e) { /* this page only */ }
      if (home) {
        window.ink.print(hide ? 'The bear will stay home.' : 'The bear will follow you around again.');
        return;
      }
      if (pal) pal.hidden = hide;
      if (!hide && !pal) start();
      window.ink.print(hide ? 'The bear has gone home. /bear brings it back.' : 'The bear is back.');
    }
  });

  start();
})();
