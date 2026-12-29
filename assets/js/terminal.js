/* iyan-nekib — the command bar.
   The boot gate lives inline in index.html so it cannot be stranded
   by a failed request for this file. Everything here is progressive
   enhancement: with JS off the prompt is hidden and the nav/social
   rows are plain links. */

(function () {
  'use strict';

  /* The one place the site's version lives. The home screen's label
     is written from it, so the string is never typed twice. Bump it
     here: patch for fixes, minor for a feature or a page. */
  var VERSION = '2.5.0';

  /* Project pages sit a directory down, so their command targets need
     a prefix. The page declares it rather than the script guessing
     from the URL, which breaks the moment anything is renamed. */
  var ROOT = document.documentElement.getAttribute('data-root') || '';

  function wantsMotion() {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  var out, cmd, hint;

  /* each command's echo and output share one .entry, so consecutive
     commands stay visually separate instead of running together */
  var current = null;

  function newEntry() {
    current = document.createElement('div');
    current.className = 'entry';
    out.appendChild(current);
  }

  /* index.html and the directory that serves it are the same page */
  function samePath(href) {
    var probe = document.createElement('a');
    probe.href = href;
    var tidy = function (p) { return p.replace(/index\.html$/, ''); };
    return tidy(probe.pathname) === tidy(window.location.pathname);
  }

  /* what this page is called, in the site's own terms */
  function whereAmI() {
    var path = window.location.pathname.replace(/index\.html$/, '');
    var m = /((?:projects\/)?[^/]+)\.html$/.exec(path);
    return m ? 'on /' + m[1] : 'home';
  }

  function alreadyHere() { print("You're already " + whereAmI() + '.'); }

  /* lets the optional scripts react without this one knowing of them */
  function tell(what) {
    document.dispatchEvent(new CustomEvent('ink', { detail: what }));
  }

  function go(href) {
    var url = ROOT + href;
    /* navigating to the page you are already on reloads it, which
       replays the entrance for no reason and loses the output log */
    if (samePath(url)) { alreadyHere(); return; }
    window.location.href = url;
  }

  /* Same idea for links. The nav bars already omit the current page,
     but the home screen lists /home among its own rows. */
  function initCurrent() {
    [].forEach.call(document.querySelectorAll('.cmdbar-nav a, a.row'), function (a) {
      if (!samePath(a.href)) return;
      a.setAttribute('aria-current', 'page');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (!out) return;
        /* say so where every other answer appears. Clicking again
           repeats the answer rather than stacking copies of it. */
        var old = out.querySelector('.entry[data-here]');
        if (old) old.remove();
        newEntry();
        current.setAttribute('data-here', '');
        print('> ' + (a.querySelector('.row-cmd') || a).textContent.trim(), 'line-echo');
        alreadyHere();
        keepPromptInView();
        tell('ok');
      });
    });
  }

  /* The page to go back to, if there is one on this site. The
     navigation API only counts entries from here, which is exactly the
     question; without it, the referrer has to do. */
  function canGoBack() {
    if (window.navigation && 'canGoBack' in window.navigation) return window.navigation.canGoBack;
    return window.history.length > 1 &&
      document.referrer.indexOf(window.location.origin + '/') === 0;
  }

  function goBack() {
    var link = document.querySelector('[data-back]');
    if (canGoBack()) { window.history.back(); return; }
    if (!link) { print('Nothing to go back to.'); return; }
    try { sessionStorage.setItem('ink.nav', 'back'); } catch (e) { /* default wipe */ }
    window.location.href = link.href;
  }

  function initBack() {
    var link = document.querySelector('[data-back]');
    if (link) link.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      goBack();
    });
    /* the projects list reads this to return you to the entry you left */
    var slug = /projects\/([^/]+)\.html$/.exec(window.location.pathname);
    if (slug) try { sessionStorage.setItem('ink.from', slug[1]); } catch (e) { /* lands at the top */ }
  }

  /* Which way the page transition should wipe. The choice is made on
     the page being left, but the animation belongs to the page being
     entered, so it travels in sessionStorage and is read back by that
     page's head script -- before first paint, or the transition is
     already configured by the time we get a say. */
  function initNavDirection() {
    [].forEach.call(document.querySelectorAll('a[data-nav]'), function (a) {
      a.addEventListener('click', function () {
        try {
          sessionStorage.setItem('ink.nav', a.getAttribute('data-nav'));
        } catch (e) { /* private browsing — the default wipe is fine */ }
      });
    });
  }
  function openTab(href) { window.open(href, '_blank', 'noopener'); }

  function reboot() {
    try {
      sessionStorage.removeItem('ink.booted');
      sessionStorage.removeItem('ink.noted');
    } catch (e) { /* non-fatal */ }
    window.location.reload();
  }

  var EMAIL = 'iyan.n@outlook.com';
  var SOURCE = 'https://github.com/IyanekiB/IyanekiB.github.io';

  /* slug, as it appears in the address, and the name to list it by */
  var PROJECTS = {
    'neura-glove':          'NEURA Glove',
    'disease-prediction':   'Disease-Symptom Prediction',
    'train-simulation':     'Train System Simulation',
    'civilization-replica': 'Java Civilization VI Replica',
    'mips-cpu':             '32-bit MIPS CPU'
  };
  var SLUGS = Object.keys(PROJECTS);

  /* "default" is the absence of a choice: blue, with a colour of its own
     for each project. The other names are checked in every page's head
     script as well. */
  var THEMES = ['default', 'blue', 'amber', 'green'];

  function pad(text, width) {
    return text + ' '.repeat(Math.max(1, width - text.length));
  }

  function email() {
    printLink(EMAIL, 'mailto:' + EMAIL);
    if (!navigator.clipboard) return;
    /* the entry is held on to: another command may have started its own
       by the time the browser answers. Say "copied" only if it was. */
    var entry = current;
    navigator.clipboard.writeText(EMAIL).then(function () {
      print('Copied to your clipboard.', 'line-echo', entry);
      keepPromptInView();
    }, function () { /* refused — the address is on screen either way */ });
  }

  function openProject(arg) {
    if (!arg) {
      print('Which one?');
      SLUGS.forEach(function (s) { print('  /open ' + pad(s, 22) + PROJECTS[s]); });
      return;
    }
    /* enough of the name to be sure is enough: /open neura */
    var hits = SLUGS.indexOf(arg) > -1 ? [arg] : SLUGS.filter(function (s) {
      return s.indexOf(arg) > -1;
    });
    if (hits.length === 1) { go('projects/' + hits[0] + '.html'); return; }
    print((hits.length ? 'More than one project matches: ' : 'No project called: ') + arg, 'line-err');
    print('Type /open to list them.');
  }

  function theme(arg) {
    var root = document.documentElement;
    var now = root.dataset.theme || 'default';
    if (THEMES.indexOf(arg) === -1) {
      if (arg) print('No theme called: ' + arg, 'line-err');
      THEMES.forEach(function (t) {
        print('  /theme ' + pad(t, 10) + (t === now ? '(current)' : ''));
      });
      return;
    }
    if (arg === 'default') delete root.dataset.theme;
    else root.dataset.theme = arg;
    try {
      if (arg === 'default') localStorage.removeItem('ink.theme');
      else localStorage.setItem('ink.theme', arg);
    } catch (e) { /* lasts for this page only */ }
    print('Theme set to ' + arg + '.');
  }

  function whoami() {
    print('Iyan Nekib, Associate Data Engineer at IBM Canada');
    print('Halifax, Nova Scotia');
  }

  function colophon() {
    print('Plain HTML, CSS and JS. No frameworks, no build step.');
    print('Set in IBM Plex Mono and hosted on GitHub Pages.');
    printLink('Read the source', SOURCE);
  }

  /* one property per command — /help reads this, so it can never
     fall out of sync, and adding a command is a single line */
  var CMDS = {
    home:     { d: 'Start here',                  run: function () { go('./'); } },
    about:    { d: 'Background and skills',       run: function () { go('about.html'); } },
    projects: { d: 'What I have built',           run: function () { go('projects.html'); } },
    resume:   { d: 'Read or download it',            run: function () { go('resume.html'); } },
    back:     { d: 'The page you came from',      run: goBack },
    open:     { d: 'Open a project by name',      run: openProject, args: SLUGS },
    email:    { d: 'Show and copy my address',    run: email },
    github:   { d: 'github.com/IyanekiB',         run: function () { openTab('https://github.com/IyanekiB'); } },
    linkedin: { d: 'in/iyan-nekib',               run: function () { openTab('https://www.linkedin.com/in/iyan-nekib/'); } },
    whoami:   { d: 'The short version',           run: whoami },
    theme:    { d: 'Change the accent colour',    run: theme, args: THEMES },
    colophon: { d: 'How this site is made',       run: colophon },
    version:  { d: 'What this build is',          run: function () { print('iyan-nekib v' + VERSION); } },
    help:     { d: 'List every command',          run: printHelp },
    clear:    { d: 'Clear the output',            run: function () { out.replaceChildren(); current = null; } },
    reboot:   { d: 'Replay the opening sequence', run: reboot }
  };

  var NAMES = Object.keys(CMDS);

  /* how an optional script adds a command of its own */
  window.ink = {
    add: function (name, entry) { CMDS[name] = entry; NAMES.push(name); },
    print: function (text) { print(text); }
  };

  /* textContent only — never innerHTML, so typed input can never
     introduce markup */
  function print(text, cls, entry) {
    var el = document.createElement('div');
    el.className = cls || 'line-out';
    el.textContent = text;
    (entry || current || out).appendChild(el);
    return el;
  }

  function printLink(text, href) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    print('').appendChild(a);
  }

  function printHelp() {
    print('Commands:');
    NAMES.forEach(function (n) { print('  /' + pad(n, 12) + CMDS[n].d); });
  }

  /* Input is a command and an optional argument. A project's address,
     as every project page echoes it in its header, is accepted as
     another way of writing /open. */
  function parse(raw) {
    var text = raw.trim().replace(/^\/+/, '').toLowerCase()
      .replace(/^projects\/(?=.)/, 'open ');
    var cut = text.search(/\s/);
    return cut === -1
      ? { name: text, arg: '' }
      : { name: text.slice(0, cut), arg: text.slice(cut).trim() };
  }

  function known(name) {
    return Object.prototype.hasOwnProperty.call(CMDS, name);
  }

  /* edit distance, for a mistyped command */
  function distance(a, b) {
    var row = [], i, j;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) {
      var diag = row[0];
      row[0] = i;
      for (j = 1; j <= b.length; j++) {
        var up = row[j];
        row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
        diag = up;
      }
    }
    return row[b.length];
  }

  /* two slips at most, and never more than a third of the word, so a
     short command is not offered for something unrelated */
  function nearest(name) {
    var best = null, least = Infinity;
    NAMES.forEach(function (n) {
      var d = distance(name, n);
      if (d < least) { least = d; best = n; }
    });
    return least <= Math.min(2, Math.ceil(best.length / 3)) ? best : null;
  }

  /* output is added above the prompt, which pushes it down the page */
  function keepPromptInView() {
    cmd.scrollIntoView({ block: 'nearest' });
  }

  function submit(raw) {
    var p = parse(raw);
    if (!p.name) return;

    newEntry();
    print('> ' + raw.trim(), 'line-echo');

    if (known(p.name)) {
      CMDS[p.name].run(p.arg);
      tell('ok');
    } else {
      var guess = nearest(p.name);
      print('Unknown command: ' + p.name, 'line-err');
      print(guess ? 'Did you mean /' + guess + '?' : 'Type /help to list what is available.');
      tell('unknown');
    }
    keepPromptInView();
  }

  /* Completes the command name, or the argument for a command that
     lists what it accepts. "shared" is the whole line as far as every
     match agrees on it. */
  function complete(value) {
    var line = value.replace(/^\s+/, '').replace(/^\/+/, '').toLowerCase();
    var lead = '/', pool = NAMES, frag = line;

    var m = /^(projects\/)(.*)$/.exec(line) || /^(\S+\s+)(.*)$/.exec(line);
    if (m) {
      var name = m[1].trim();
      pool = name === 'projects/' ? SLUGS : (known(name) && CMDS[name].args) || [];
      lead = '/' + m[1];
      frag = m[2];
    }

    var hits = pool.filter(function (n) { return n.indexOf(frag) === 0; });
    if (!hits.length) return null;

    var shared = hits.reduce(function (a, b) {
      var i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return a.slice(0, i);
    });

    return { hits: hits, shared: lead + shared, lead: lead };
  }

  /* the markup carries the name only; the version is appended here so
     it cannot drift from VERSION above */
  function stampVersion() {
    var el = document.getElementById('ver');
    if (el) el.textContent = 'iyan-nekib v' + VERSION;
  }

  /* A video that will not load leaves its poster up and says nothing,
     so it reads as a still image rather than a broken one. These files
     are large, and a host that cannot serve byte ranges cannot stream
     them at all, so the failure is worth naming. The <source> error
     does not bubble, hence the capture listener. */
  function initMedia() {
    [].forEach.call(document.querySelectorAll('.media-box video'), function (v) {
      v.addEventListener('error', function () {
        if (v.dataset.failed) return;
        v.dataset.failed = '1';

        var src = v.querySelector('source');
        var note = document.createElement('p');
        note.className = 'media-note';
        note.textContent = 'The demo video could not load here. ';

        if (src) {
          var link = document.createElement('a');
          link.className = 'link';
          link.href = src.getAttribute('src');
          link.textContent = 'Open the file directly';
          note.appendChild(link);
        }
        v.parentNode.appendChild(note);
      }, true);
    });
  }

  /* Two paper notes, built here rather than written into nine copies:
     one place to change the wording, and the prompt note then exists
     exactly when the prompt does -- html:not(.js) hides the command bar
     entirely, so a note pointing at it would otherwise point at
     nothing. Decorative, hence aria-hidden. */
  /* A hooked arrow: it leaves the underside of the note, swings out
     past the edge of the window, then comes back in and down at the
     thing the note is talking about. Two cubics, and it crosses
     neither itself nor the paper it comes from. The tail sits at 41%
     across the box: far enough right that it clears the note's edge
     once the box is offset, and still leaving the swing room to its
     right. The barbs are the end tangent rotated by thirty degrees
     either way, so the head stays square to the curve however the
     whole thing is scaled. */
  var ARROW =
    '<svg class="note-arrow" viewBox="0 0 140 132" aria-hidden="true" focusable="false">' +
      '<path d="M57 4 C 112 0, 140 32, 134 68 C 128 108, 54 114, 4 126"/>' +
      '<path d="M4 126 L 25 132"/>' +
      '<path d="M4 126 L 20 111"/>' +
    '</svg>';

  function makeNote(cls, text) {
    var note = document.createElement('aside');
    note.className = 'note ' + cls;
    note.setAttribute('aria-hidden', 'true');

    var body = document.createElement('span');
    body.textContent = text;          /* textContent, never innerHTML */
    note.appendChild(body);

    /* the arrow is static art of ours, so markup is safe here */
    note.insertAdjacentHTML('beforeend', ARROW);
    return note;
  }

  function initNotes() {
    /* the window clips its own contents, so the note that hangs over
       its edge has to be a sibling -- .stage is that wrapper */
    var stage = document.querySelector('.stage');
    if (stage && document.querySelector('.rows')) {
      stage.appendChild(makeNote('note-nav', 'you can jump from here'));
    }

    var form = document.getElementById('prompt');
    if (!form || !form.parentNode) return;

    /* already used the prompt this session, so the note has done its job */
    try { if (sessionStorage.getItem('ink.noted')) return; } catch (e) { /* show it */ }

    /* On the home screen the terminal clips its own contents, so this
       note goes in the same wrapper as the other one in order to hang
       over the edge. Elsewhere the page body does not clip, so it can
       sit against the prompt directly. */
    var host = stage || form.parentNode;
    host.classList.add('note-host');
    host.appendChild(makeNote('note-prompt', 'Type where you want to go from here as well!'));
  }

  function retireNote() {
    try { sessionStorage.setItem('ink.noted', '1'); } catch (e) { /* returns next page */ }
    var note = document.querySelector('.note-prompt:not(.gone)');
    if (!note) return;
    if (!wantsMotion()) { note.remove(); return; }
    note.classList.add('gone');
    setTimeout(function () { note.remove(); }, 450);
  }

  function size() {
    cmd.style.width = cmd.value.length + 'ch';
    hint.hidden = cmd.value.length > 0;
  }

  /* Character displacement on hover, in the style of patrickheng.com.
     Decorative, so it is off for touch and for reduced-motion. For SVG
     <use> elements a CSS translate of 1px equals one user unit, which
     is why both paths share the same unit string. */
  function initJitter() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    /* Split marked labels into per-character spans once, grouped by
       word. The grouping matters: characters are inline-block, so a
       line can break between any two of them — which split "/about"
       down the middle in prose. A nowrap wrapper per word stops that
       while still allowing a break at the spaces, which long project
       titles need or they overflow a narrow window. */
    [].forEach.call(document.querySelectorAll('.jt'), function (el) {
      var frag = document.createDocumentFragment();
      el.textContent.split(/(\s+)/).forEach(function (chunk) {
        if (!chunk) return;
        if (/^\s+$/.test(chunk)) {
          frag.appendChild(document.createTextNode(chunk));
          return;
        }
        var word = document.createElement('span');
        word.className = 'jw';
        chunk.split('').forEach(function (ch) {
          var s = document.createElement('span');
          s.className = 'jc';
          s.textContent = ch;
          word.appendChild(s);
        });
        frag.appendChild(word);
      });
      el.replaceChildren(frag);
    });

    function wire(host, parts, amp) {
      var timer = null;
      function set(p, x, y) {
        p.style.setProperty('--jx', x + 'px');
        p.style.setProperty('--jy', y + 'px');
      }
      function tick() {
        [].forEach.call(parts, function (p) {
          set(p, ((Math.random() - 0.5) * 2 * amp).toFixed(2),
                 ((Math.random() - 0.5) * 2 * amp).toFixed(2));
        });
      }
      function stop() {
        clearInterval(timer);
        timer = null;
        [].forEach.call(parts, function (p) { set(p, 0, 0); });
      }
      host.addEventListener('pointerenter', function () {
        if (timer) return;
        tick();
        timer = setInterval(tick, 90);
      });
      host.addEventListener('pointerleave', stop);
    }

    [].forEach.call(document.querySelectorAll('.jitter'), function (el) {
      wire(el, el.querySelectorAll('.jl'), 0.5);
    });
    [].forEach.call(document.querySelectorAll('.jt'), function (el) {
      wire(el, el.querySelectorAll('.jc'), 1.2);
    });
  }

  /* Proximity highlight: each word brightens by how near the pointer
     is. The page carries ~500 words, so the per-frame pass culls by
     container bounding box first and only measures words that could
     possibly be lit. Positions are cached in DOCUMENT space, which
     means scrolling needs no re-measure at all. */
  function initProx() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    var PROSE = '.bio p, .item-note, .item-list li, .item-title, .item-role, .tags, .lede, .work-cat, .work-desc';
    var R = 150;
    var boxes = [];

    /* split text nodes in place so <strong> and .hl survive; their own
       text is left alone, since .pw would otherwise override the
       emphasis colour they exist to apply */
    function split(root) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
      var nodes = [], n;
      while ((n = walker.nextNode())) nodes.push(n);

      nodes.forEach(function (tn) {
        if (!tn.nodeValue.trim()) return;
        if (tn.parentNode.closest('.hl, strong')) return;

        var frag = document.createDocumentFragment();
        tn.nodeValue.split(/(\s+)/).forEach(function (tok) {
          if (!tok) return;
          if (!tok.trim()) { frag.appendChild(document.createTextNode(tok)); return; }
          var w = document.createElement('span');
          w.className = 'pw';
          w.textContent = tok;
          frag.appendChild(w);
        });
        tn.parentNode.replaceChild(frag, tn);
      });
    }

    [].forEach.call(document.querySelectorAll(PROSE), split);

    function measure() {
      var sx = window.scrollX, sy = window.scrollY;
      boxes = [].map.call(document.querySelectorAll(PROSE), function (el) {
        var r = el.getBoundingClientRect();
        return {
          l: r.left + sx, t: r.top + sy, r: r.right + sx, b: r.bottom + sy,
          lit: false,
          words: [].map.call(el.querySelectorAll('.pw'), function (w) {
            var q = w.getBoundingClientRect();
            return { el: w, x: q.left + q.width / 2 + sx, y: q.top + q.height / 2 + sy, p: 0 };
          })
        };
      });
    }

    var queued = false, px = -9999, py = -9999;

    function paint() {
      queued = false;
      var x = px + window.scrollX, y = py + window.scrollY;

      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        var dx = x < b.l ? b.l - x : (x > b.r ? x - b.r : 0);
        var dy = y < b.t ? b.t - y : (y > b.b ? y - b.b : 0);

        if (dx > R || dy > R) {
          if (b.lit) {
            for (var k = 0; k < b.words.length; k++) {
              if (b.words[k].p) { b.words[k].p = 0; b.words[k].el.style.setProperty('--p', '0'); }
            }
            b.lit = false;
          }
          continue;
        }

        b.lit = true;
        for (var j = 0; j < b.words.length; j++) {
          var w = b.words[j];
          var ex = w.x - x, ey = w.y - y;
          var d = Math.sqrt(ex * ex + ey * ey);
          /* 1 - (d/R)^2 holds near full strength through the middle
             of the pool and softens only at its edge. The previous
             (1 - d/R)^1.5 fell away immediately from the centre, which
             is why the effect read as barely there. */
          var t = d / R;
          var v = d >= R ? 0 : Math.round((1 - t * t) * 100) / 100;
          if (v !== w.p) { w.p = v; w.el.style.setProperty('--p', v); }
        }
      }
    }

    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(paint);
    }

    window.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      schedule();
    }, { passive: true });

    /* the pointer holds still while the page moves under it. Two
       settle passes: the first catches the new scroll position, the
       second runs after any section reveal has finished moving its
       own content, which would otherwise leave cached word centres
       off by the reveal's own translate. */
    var settle = null, settleLate = null;
    window.addEventListener('scroll', function () {
      schedule();
      clearTimeout(settle);
      clearTimeout(settleLate);
      settle = setTimeout(function () { measure(); schedule(); }, 200);
      settleLate = setTimeout(function () { measure(); schedule(); }, 2600);
    }, { passive: true });

    window.addEventListener('resize', function () { measure(); schedule(); });

    measure();
    if (document.fonts) document.fonts.ready.then(function () { measure(); schedule(); });
  }

  /* The browser window is a read-out, not a second navigation: its
     tab, screenshot and address follow whichever entry is level
     with it. The tabs are ordinary anchors, so with the script off
     they still jump to the right section and every project stays
     reachable.

     Deliberately not an IntersectionObserver. Collapsing the root
     to a zero-height band reports several entries in one callback
     during a fast or a smooth scroll, and callback entries carry
     no defined order — so "the last intersecting one" was an
     arbitrary pick among them, which skipped entries going down
     and froze going up. Scroll position answers the question
     directly, and identically in both directions. */
  function cameBack() {
    var act = window.navigation && window.navigation.activation;
    if (act && act.navigationType) {
      return act.navigationType === 'traverse' && !!act.from && act.entry.index < act.from.index;
    }
    var nav = performance.getEntriesByType('navigation')[0];
    return !!nav && nav.type === 'back_forward';
  }

  function initBrowser() {
    var win = document.querySelector('.browser');
    var list = document.querySelector('.work-list');
    if (!win || !list) return;

    var tabs = win.querySelectorAll('.tab');
    var shots = win.querySelectorAll('.shot');
    var slug = win.querySelector('.u-slug');
    var view = win.querySelector('a.browser-view');
    var items = list.querySelectorAll('.work-item');

    /* one tab and one screenshot per entry, or the indices below
       mean nothing — leave the markup as authored instead */
    if (!items.length ||
        tabs.length !== items.length ||
        shots.length !== items.length) return;

    var at = -1;        /* -1 so the first pass always applies */
    var rows = [];
    var lock = false;   /* held while a tab click drives the scroll */
    var quiet = null;
    var frame = 0;

    list.classList.add('sync');

    function setActive(i) {
      if (i === at || i < 0 || i >= items.length) return;
      var first = at === -1;
      at = i;

      for (var k = 0; k < items.length; k++) {
        var on = (k === i);
        tabs[k].classList.toggle('is-on', on);
        shots[k].classList.toggle('is-on', on);
        items[k].classList.toggle('is-on', on);
        if (on) tabs[k].setAttribute('aria-current', 'true');
        else tabs[k].removeAttribute('aria-current');
      }

      if (items[i].dataset.accent) win.dataset.accent = items[i].dataset.accent;

      /* the screenshot opens whichever project it is showing */
      var more = items[i].querySelector('.work-more a');
      if (view && more) view.href = more.href;

      if (!slug) return;
      slug.textContent = items[i].dataset.slug || '';
      /* restart the blur: new text alone will not replay an
         animation that has already finished */
      slug.style.animation = 'none';
      if (first) return;          /* arriving is not a change of tab */
      void slug.offsetWidth;
      slug.style.animation = '';
    }

    /* Each entry's TEXT, in document space, so scrolling needs no
       re-measure. The content group and not the padded box: the box
       is mostly breathing room, and its centre can sit a long way
       from the words it belongs to. */
    function measure() {
      var y = window.pageYOffset;
      rows = [].map.call(items, function (el) {
        var a = el.firstElementChild.getBoundingClientRect();
        var b = el.lastElementChild.getBoundingClientRect();
        return { mid: (a.top + b.bottom) / 2 + y };
      });
    }

    /* How far down the viewport the live entry should sit.

       Deliberately computed from the window's PINNED geometry — its
       resolved sticky offset plus half its height — and not from
       where its rect happens to be right now. Before the sticky
       engages the window sits far lower, so a line read off the
       live rect moves as you scroll, and a tab jump aimed with the
       unpinned value landed a whole entry short.

       Beside the list, the line is the window's own middle, so the
       lit entry ends up level with the screenshot describing it.
       Stacked above the list on a narrow screen, that middle is
       behind the window, so the line drops to the centre of what is
       left below it. Which case we are in is decided by whether the
       two columns overlap horizontally — true at any scroll offset,
       unlike comparing their tops, and it cannot drift away from
       the CSS breakpoint the way a restated media query would. */
    function refOffset() {
      var w = win.getBoundingClientRect();
      var l = list.getBoundingClientRect();
      var h = window.innerHeight;
      var top = parseFloat(window.getComputedStyle(win).top) || 0;
      var stacked = !(w.right <= l.left + 1 || w.left >= l.right - 1);
      var mid = stacked
        ? (top + w.height) + (h - top - w.height) / 2
        : top + w.height / 2;
      return Math.min(Math.max(mid, 0), h);
    }

    function pick() {
      if (lock || !rows.length) return;

      var y = window.pageYOffset;
      var h = window.innerHeight;
      var doc = document.documentElement;
      var best = 0;

      /* The page ends shortly after the last entry, so that entry's
         centre can never reach the line. Without these two clamps
         the last project would be unreachable by scrolling. */
      if (y <= 0) {
        best = 0;
      } else if (y + h >= doc.scrollHeight - 2) {
        best = rows.length - 1;
      } else {
        var line = y + refOffset();
        var near = Infinity;
        for (var i = 0; i < rows.length; i++) {
          var d = Math.abs(rows[i].mid - line);
          if (d < near) { near = d; best = i; }
        }
      }

      setActive(best);
    }

    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(function () { frame = 0; pick(); });
    }

    function release() {
      clearTimeout(quiet);
      lock = false;
      pick();
    }

    /* a programmatic scroll is finished when it stops moving */
    function armRelease() {
      clearTimeout(quiet);
      quiet = setTimeout(release, 180);
    }

    var soft = wantsMotion();

    [].forEach.call(tabs, function (t, i) {
      t.addEventListener('click', function (e) {
        e.preventDefault();
        measure();
        setActive(i);

        /* scroll by the same formula pick() reads, so where the
           click lands and where the logic looks are one number and
           the window cannot snap to a neighbour on arrival */
        lock = true;
        var top = Math.max(0, rows[i].mid - refOffset());
        /* reduced motion gets the same destination, arrived at
           instantly. Letting the plain anchor jump handle it would
           land on scroll-margin instead and then re-pick, showing a
           different project from the one that was clicked. */
        if ('scrollBehavior' in document.documentElement.style) {
          window.scrollTo({ top: top, behavior: soft ? 'smooth' : 'auto' });
        } else {
          window.scrollTo(0, top);      /* object form is ignored without it */
        }
        armRelease();
      });
    });

    window.addEventListener('scroll', function () {
      if (lock) { armRelease(); return; }   /* hold until the jump settles */
      schedule();
    }, { passive: true });

    if ('onscrollend' in window) {
      window.addEventListener('scrollend', function () { if (lock) release(); });
    }

    window.addEventListener('resize', function () { measure(); schedule(); });

    /* Coming back from a project lands on that project. A hash is the
       same request made by a plain link. Everything on the way there is
       marked as seen: returning should look like nothing was lost. */
    function landing() {
      var hash = /^#p(\d+)$/.exec(window.location.hash);
      if (hash) return +hash[1] - 1;
      if (document.documentElement.dataset.nav !== 'back' && !cameBack()) return -1;
      var from = null;
      try { from = sessionStorage.getItem('ink.from'); } catch (e) { /* top it is */ }
      return [].findIndex.call(items, function (el) { return el.dataset.slug === from; });
    }

    function land() {
      var i = landing();
      if (i < 0 || !rows[i]) return;
      window.scrollTo(0, Math.max(0, rows[i].mid - refOffset()));
      setActive(i);
      for (var k = 0; k < items.length; k++) {
        if (items[k].getBoundingClientRect().top < window.innerHeight) items[k].classList.add('seen', 'still');
      }
    }

    measure();
    land();
    pick();
    window.addEventListener('pageshow', function (e) { if (!e.persisted) land(); });

    /* the layout is measured in ch, so a late webfont swap moves
       every entry out from under the positions cached above */
    if (document.fonts) {
      document.fonts.ready.then(function () { measure(); schedule(); });
    }
    setTimeout(function () { measure(); schedule(); }, 1400);
  }

  function init() {
    stampVersion();
    initCurrent();
    initNavDirection();
    initBack();
    initMedia();
    initNotes();
    initBrowser();
    initJitter();
    initProx();

    var form = document.getElementById('prompt');
    out = document.getElementById('out');
    cmd = document.getElementById('cmd');
    hint = document.getElementById('hint');
    if (!form || !cmd) return;

    var history = [];
    var cursor = 0;

    size();
    cmd.addEventListener('input', size);

    form.addEventListener('click', function (e) {
      if (e.target.tagName !== 'INPUT') cmd.focus();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = cmd.value;
      if (!raw.trim()) return;
      history.push(raw);
      cursor = history.length;
      cmd.value = '';
      size();
      retireNote();         /* before the command: /reboot brings it back */
      submit(raw);
    });

    cmd.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        /* Tab only completes when there is something to complete. In
           every other case it moves focus as usual, or a keyboard
           visitor could never get past the prompt. */
        if (e.shiftKey || !cmd.value.trim()) return;
        var m = complete(cmd.value);
        if (!m || (m.hits.length === 1 && cmd.value === m.shared)) return;
        e.preventDefault();
        cmd.value = m.shared;
        size();
        if (m.hits.length > 1) {
          newEntry();
          print(m.hits.map(function (n) { return m.lead + n; }).join('   '));
          keepPromptInView();
        }
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!history.length) return;
        e.preventDefault();
        cursor += (e.key === 'ArrowUp' ? -1 : 1);
        cursor = Math.max(0, Math.min(history.length, cursor));
        cmd.value = history[cursor] || '';
        size();
      }
    });
  }

  /* Every navigation starts at the top. The head script already turns
     off the browser's own scroll restoration, so this only has to cover
     the back-forward cache, where no fresh load happens at all. Two
     exceptions: a hash is a request for somewhere else, and going back
     to the projects list returns to the project you left. */
  window.addEventListener('pageshow', function (e) {
    if (window.location.hash) return;
    /* restored whole from the cache, the list is still where it was */
    if (document.querySelector('.work-list') && (e.persisted || cameBack())) return;
    window.scrollTo(0, 0);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
