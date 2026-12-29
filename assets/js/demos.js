/* Small interactive pieces for the NEURA Glove and MIPS CPU pages.

   Optional and self-contained. To remove one: delete its function here
   and the <section class="demo"> on that page. To remove them all:
   delete this file, its <script> tags, those sections, and the "Project
   demos" block in terminal.css.

   Each section is hidden in the markup and shown only once its demo has
   been built, so a visitor without this script sees no empty box. */

(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* --- helpers --------------------------------------------- */

  function make(tag, attrs, parent, text) {
    var el = document.createElement(tag);
    return dress(el, attrs, parent, text);
  }

  function draw(tag, attrs, parent, text) {
    var el = document.createElementNS(NS, tag);
    return dress(el, attrs, parent, text);
  }

  function dress(el, attrs, parent, text) {
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }

  function key(parent, text, run) {
    var b = make('button', { type: 'button', 'class': 'key' }, parent, text);
    b.addEventListener('click', run);
    return b;
  }

  /* a row of buttons of which one is pressed */
  function choice(parent, label, names, run) {
    var row = make('div', { 'class': 'demo-row', role: 'group', 'aria-label': label }, parent);
    var keys = names.map(function (n, i) {
      return key(row, n, function () { set(i); run(i); });
    });
    function set(i) {
      keys.forEach(function (k, j) { k.setAttribute('aria-pressed', i === j ? 'true' : 'false'); });
    }
    set(0);
    return { row: row, set: set };
  }

  /* text with one accented part, built without markup strings */
  function say(el, before, strong, after) {
    el.textContent = before;
    if (strong !== undefined) make('b', {}, el, strong);
    if (after) el.appendChild(document.createTextNode(after));
  }

  /* calls step(seconds) while the demo is on screen and running */
  function ticker(box, step) {
    var on = false, visible = false, last = 0, frame = 0;
    function run(t) {
      frame = 0;
      if (!on || !visible) return;
      step(Math.min((t - last) / 1000, 0.05));
      last = t;
      frame = requestAnimationFrame(run);
    }
    function kick() {
      if (on && visible && !frame) { last = performance.now(); frame = requestAnimationFrame(run); }
    }
    new IntersectionObserver(function (es) {
      visible = es[es.length - 1].isIntersecting;
      kick();
    }).observe(box);
    return {
      start: function () { on = true; kick(); },
      stop: function () { on = false; },
      running: function () { return on; }
    };
  }

  function gauss() {
    return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  }

  var DEMOS = {};

  /* --- NEURA Glove: 21 joints and a Kalman filter ------------ */

  /* x, y of each finger's base, its lean in degrees, three bone lengths
     and how far each of its joints folds. Units are roughly palm
     widths: y runs up the hand, z comes out of the back of it. */
  var FINGERS = [
    { x: -0.62, y: 0.55, a: -48, l: [0.56, 0.46, 0.36], fold: [38, 48, 52], r: 0.2 },
    { x: -0.5,  y: 1.5,  a: -10, l: [0.68, 0.45, 0.33], fold: [84, 98, 62], r: 0.185 },
    { x: -0.07, y: 1.6,  a: -1,  l: [0.75, 0.49, 0.35], fold: [86, 98, 62], r: 0.19 },
    { x: 0.35,  y: 1.52, a: 8,   l: [0.68, 0.47, 0.33], fold: [86, 98, 62], r: 0.185 },
    { x: 0.73,  y: 1.32, a: 19,  l: [0.54, 0.35, 0.28], fold: [86, 98, 62], r: 0.165 }
  ];

  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function mix(a, ka, b, kb) { return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function unit(a) { var m = Math.sqrt(dot(a, a)) || 1; return [a[0] / m, a[1] / m, a[2] / m]; }

  /* where every joint is for five curls between 0 and 1. Each finger is
     its four joints, plus the direction and the back of each bone. */
  function skeleton(curls) {
    return FINGERS.map(function (f, i) {
      var lean = f.a * Math.PI / 180;
      var out = [Math.sin(lean), Math.cos(lean), i ? 0 : -0.12];
      out = unit(out);
      /* four fingers fold straight down onto the palm; the thumb folds
         across it */
      var into = i ? [0, 0, -1] : unit(add([0.72, 0.1, -0.62], out, -dot([0.72, 0.1, -0.62], out)));
      var at = [f.x, f.y, i ? 0 : -0.12], turn = 0, joints = [at], bones = [];
      f.l.forEach(function (len, k) {
        turn += Math.max(-0.12, Math.min(1.08, curls[i])) * f.fold[k] * Math.PI / 180;
        var dir = mix(out, Math.cos(turn), into, Math.sin(turn));
        at = add(at, dir, len);
        joints.push(at);
        bones.push({ dir: dir, back: mix(out, Math.sin(turn), into, -Math.cos(turn)) });
      });
      return { joints: joints, bones: bones };
    });
  }

  /* The hand as one continuous skin. Rounded shapes for the palm and
     fingers are melted together into a field of distances, and the
     surface where that field crosses zero is traced into triangles
     (the "surface nets" method). It is built once, with the hand open.

     Each corner then remembers which joint it is nearest, where it sits
     relative to that joint and how far through the bend it is, so the
     vertex shader can fold it without pinching the knuckles. */
  function handSkin() {
    var CELL = 0.042, LO = [-1.92, -0.95, -0.62], N = [78, 106, 28];
    var rest = skeleton([0, 0, 0, 0, 0]);

    /* distance to a rod with a radius at each end, squashed front to back */
    function rod(p, a, b, ra, rb, flat) {
      var dx = b[0] - a[0], dy = b[1] - a[1], dz = (b[2] - a[2]) / flat;
      var px = p[0] - a[0], py = p[1] - a[1], pz = (p[2] - a[2]) / flat;
      var h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
      px -= dx * h; py -= dy * h; pz -= dz * h;
      return Math.sqrt(px * px + py * py + pz * pz) - ra - (rb - ra) * h;
    }
    function melt(a, b, k) {
      var h = Math.max(k - Math.abs(a - b), 0) / k;
      return Math.min(a, b) - h * h * k / 4;
    }
    function finger(p, i) {
      var j = rest[i].joints, r = FINGERS[i].r;
      return Math.min(
        rod(p, j[0], j[1], r * 1.03, r * 0.95, 0.95),
        rod(p, j[1], j[2], r * 0.97, r * 0.87, 0.93),
        rod(p, j[2], j[3], r * 0.89, r * 0.74, 0.88));
    }
    function field(p) {
      var palm = rod(p, [0, -1.6, 0], [0, 0.05, 0], 0.44, 0.45, 0.72);
      for (var i = 1; i < 5; i++) {
        var j = rest[i].joints[0];
        palm = melt(palm, rod(p, [j[0] * 0.55, 0.3, -0.02], j, 0.36, FINGERS[i].r * 1.02, 0.78), 0.26);
      }
      /* the pads at the base of the thumb and below the little finger */
      palm = melt(palm, rod(p, [-0.2, 0.25, -0.16], add(rest[0].joints[0], [0, 0, 0], 1), 0.3, 0.235, 0.9), 0.24);
      palm = melt(palm, rod(p, [0.42, 0.3, -0.16], [0.5, 0.85, -0.12], 0.22, 0.2, 0.9), 0.24);
      var tips = finger(p, 0);
      for (i = 1; i < 5; i++) tips = Math.min(tips, finger(p, i));
      return melt(palm, tips, 0.1);
    }

    var nx = N[0], ny = N[1], nz = N[2], vals = new Float32Array(nx * ny * nz), at = 0, x, y, z;
    for (z = 0; z < nz; z++) for (y = 0; y < ny; y++) for (x = 0; x < nx;) {
      var here = field([LO[0] + x * CELL, LO[1] + y * CELL, LO[2] + z * CELL]);
      /* this far from the skin, the next few samples cannot reach it */
      var skip = 1 + Math.floor(Math.abs(here) * 0.85 / CELL);
      while (skip-- && x < nx) { vals[at++] = here; x++; }
    }

    var ids = new Int32Array(nx * ny * nz), points = [], index = [];
    var sx = 1, sy = nx, sz = nx * ny;
    for (z = 0; z < nz - 1; z++) for (y = 0; y < ny - 1; y++) for (x = 0; x < nx - 1; x++) {
      var c = x + y * sy + z * sz, sum = [0, 0, 0], hits = 0;
      for (var e = 0; e < 12; e++) {
        /* the twelve edges of a cell: an axis, and a corner of the other two */
        var ax = e >> 2, u = e & 1, v = (e >> 1) & 1;
        var o = [0, 0, 0]; o[(ax + 1) % 3] = u; o[(ax + 2) % 3] = v;
        var a = c + o[0] + o[1] * sy + o[2] * sz, b = a + [sx, sy, sz][ax];
        if ((vals[a] < 0) === (vals[b] < 0)) continue;
        o[ax] = vals[a] / (vals[a] - vals[b]);
        sum[0] += o[0]; sum[1] += o[1]; sum[2] += o[2]; hits++;
      }
      if (!hits) continue;
      points.push([LO[0] + (x + sum[0] / hits) * CELL, LO[1] + (y + sum[1] / hits) * CELL, LO[2] + (z + sum[2] / hits) * CELL]);
      ids[c] = points.length;
      /* a square across each crossed edge, from the four cells round it */
      [[sx, sy, sz, y && z], [sy, sz, sx, x && z], [sz, sx, sy, x && y]].forEach(function (s) {
        if (!s[3] || (vals[c] < 0) === (vals[c + s[0]] < 0)) return;
        var q = [ids[c] - 1, ids[c - s[1]] - 1, ids[c - s[1] - s[2]] - 1, ids[c - s[2]] - 1];
        index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      });
    }

    var data = [];
    points.forEach(function (p) {
      var E = 0.02, n = unit([
        field([p[0] + E, p[1], p[2]]) - field([p[0] - E, p[1], p[2]]),
        field([p[0], p[1] + E, p[2]]) - field([p[0], p[1] - E, p[2]]),
        field([p[0], p[1], p[2] + E]) - field([p[0], p[1], p[2] - E])]);
      var f = 0, near = Infinity, thumb = finger(p, 0), index = finger(p, 1);
      for (var i = 0; i < 5; i++) { var d = finger(p, i); if (d < near) { near = d; f = i; } }

      var J = rest[f].joints, dir = rest[f].bones[0].dir, back = rest[f].bones[0].back, side = cross(dir, back);
      var rel = add(p, J[0], -1), along = dot(rel, dir), l = FINGERS[f].l;
      var k = along < l[0] * 0.75 ? 0 : along < l[0] + l[1] / 2 ? 1 : 2;
      var off = add(p, J[k], -1), s = dot(off, dir);
      var bend = Math.max(0, Math.min(1, 0.5 + s / 0.36));
      if (!k) {
        /* flesh beside a knuckle belongs to the palm, not the finger */
        var wide = Math.sqrt(Math.max(0, dot(rel, rel) - along * along)) / FINGERS[f].r;
        bend *= 1 - Math.max(0, Math.min(1, (wide - 1.2) / 0.8));
        /* and so does the web of the thumb, or it would tear */
        if (f < 2) bend *= Math.min(1, Math.abs(thumb - index) / 0.16);
      }
      bend = bend * bend * (3 - 2 * bend);
      data.push(s, dot(off, back), dot(off, side), dot(n, dir), dot(n, back), dot(n, side), f, k, bend, p[1]);
    });
    return { data: new Float32Array(data), index: new Uint16Array(index) };
  }

  /* The hand in 3D: plain WebGL, no library. Returns null without it. */
  function hand3d(parent) {
    var canvas = make('canvas', { 'class': 'hand-stage', role: 'img', 'aria-label': 'A 3D hand' });
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return null;

    var VS =
      'attribute vec3 aOff,aNor;attribute vec4 aTo;' +       /* finger, joint, bend, height */
      'uniform vec3 uJoint[15],uDir[20],uBack[20],uSide[5];uniform mat3 uTurn;uniform vec3 uCam;' +
      'varying vec3 vN;varying float vY;' +
      'void main(){int f=int(aTo.x+.5);int k=int(aTo.x*4.+aTo.y+.5);int j=int(aTo.x*3.+aTo.y+.5);' +
      /* turning the frame, rather than averaging two answers, is what
         keeps a bent knuckle as thick as a straight one */
      ' vec3 d=normalize(mix(uDir[k],uDir[k+1],aTo.z)),b=normalize(mix(uBack[k],uBack[k+1],aTo.z)),s=uSide[f];' +
      ' vec3 p=uJoint[j]+d*aOff.x+b*aOff.y+s*aOff.z;' +
      ' vN=uTurn*(d*aNor.x+b*aNor.y+s*aNor.z);vY=aTo.w;' +
      ' vec3 v=uTurn*(p-vec3(0.,1.3,0.));v.z-=uCam.x;' +
      ' gl_Position=vec4(v.x*uCam.y/uCam.z,v.y*uCam.y,-v.z*1.6667-8.,-v.z);}';
    var FS =
      'precision mediump float;varying vec3 vN;varying float vY;uniform vec3 uRim;' +
      'void main(){vec3 n=normalize(vN);vec3 skin=vec3(.88,.82,.77);' +
      ' float key=max(dot(n,normalize(vec3(-.5,.65,.7))),0.);' +
      ' float fill=.5+.5*dot(n,normalize(vec3(.6,-.2,.5)));' +
      ' float shine=pow(max(dot(n,normalize(vec3(-.28,.36,.9))),0.),24.)*.1;' +
      ' float rim=pow(1.-max(n.z,0.),3.);' +
      ' vec3 c=skin*(.14+.72*key+.2*fill)+shine+uRim*rim*.4;' +
      ' float a=smoothstep(-.8,-.2,vY);gl_FragColor=vec4(c*a,a);}';       /* the wrist fades out */

    function shader(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    var U = {};
    ['uJoint', 'uDir', 'uBack', 'uSide', 'uTurn', 'uCam', 'uRim']
      .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

    /* building the skin takes a moment, so it waits until the page has
       finished arriving; the hand is further down than that anyway */
    var skin = null;
    setTimeout(function () {
      skin = handSkin();
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, skin.data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, skin.index, gl.STATIC_DRAW);
      [['aOff', 3, 0], ['aNor', 3, 12], ['aTo', 4, 24]].forEach(function (t) {
        var at = gl.getAttribLocation(prog, t[0]);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, t[1], gl.FLOAT, false, 40, t[2]);
      });
      if (last) paint(last);
    }, 900);
    gl.enable(gl.DEPTH_TEST);

    var glow = [0.9, 0.6, 0.4], rest = skeleton([0, 0, 0, 0, 0]);
    var DIST = 7.4, ZOOM = 3.05, yaw = 0, pitch = 0, last = null;

    /* the edge light is the page's accent, whatever the project or the
       theme makes it */
    function tint() {
      var h = getComputedStyle(document.documentElement).getPropertyValue('--t-accent').trim();
      var m = /^#(..)(..)(..)$/.exec(h);
      if (m) glow = [1, 2, 3].map(function (i) { return parseInt(m[i], 16) / 255; });
    }
    tint();
    document.addEventListener('ink', function () { tint(); if (last) paint(last); });

    function paint(curls) {
      last = curls;
      if (!skin) return;
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      var cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
      var T = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];      /* by columns */
      var joint = [], dir = [], back = [], side = [];
      skeleton(curls).forEach(function (f, i) {
        var still = rest[i].bones[0];
        dir = dir.concat(still.dir); back = back.concat(still.back);
        side = side.concat(cross(still.dir, still.back));
        f.bones.forEach(function (b, k) {
          joint = joint.concat(f.joints[k]); dir = dir.concat(b.dir); back = back.concat(b.back);
        });
      });
      gl.uniform3fv(U.uJoint, joint); gl.uniform3fv(U.uDir, dir);
      gl.uniform3fv(U.uBack, back); gl.uniform3fv(U.uSide, side);
      gl.uniformMatrix3fv(U.uTurn, false, T);
      gl.uniform3f(U.uCam, DIST, ZOOM, w / h);
      gl.uniform3fv(U.uRim, glow);
      gl.drawElements(gl.TRIANGLES, skin.index.length, gl.UNSIGNED_SHORT, 0);
    }

    parent.appendChild(canvas);
    return {
      el: canvas,
      paint: paint,
      turn: function (y, p) { yaw = y; pitch = Math.max(-1.2, Math.min(1.2, p)); }
    };
  }

  /* the same skeleton as a flat drawing, for a browser without WebGL */
  function handFlat(parent) {
    var svg = draw('svg', { viewBox: '-1.8 -3.6 3.6 4.1', 'class': 'hand-stage', role: 'img',
      'aria-label': 'A hand drawn as 21 joints' }, parent);
    var g = draw('g', {}, svg);
    return {
      el: svg,
      turn: null,
      paint: function (curls) {
        g.replaceChildren();
        var hand = skeleton(curls), dots = [[0, 0.02, 0]];
        function bone(a, b) {
          draw('line', { 'class': 'bone', style: 'stroke-width:0.07', x1: a[0], y1: -a[1], x2: b[0], y2: -b[1] }, g);
        }
        hand.forEach(function (f) {
          bone(dots[0], f.joints[0]);
          for (var k = 0; k < 3; k++) bone(f.joints[k], f.joints[k + 1]);
          dots = dots.concat(f.joints);
        });
        dots.forEach(function (p) { draw('circle', { 'class': 'joint', cx: p[0], cy: -p[1], r: 0.075 }, g); });
      }
    };
  }

  DEMOS.hand = function (box) {
    var POSES = { Open: [0, 0, 0, 0, 0], Fist: [0.9, 1, 1, 1, 1], Point: [0.9, 0, 1, 1, 1], Peace: [0.95, 0, 0, 1, 1] };
    var FRONT = { yaw: -0.5, pitch: 0.22 };
    var R = 0.012, Q = 0.0009;      /* sensor noise, and how fast a hand can change */

    var steps = make('div', { 'class': 'demo-how' }, box);
    make('p', {}, steps, 'How to use it');
    steps = make('ol', {}, steps);
    say(make('li', {}, steps), 'Pick a ', 'pose', '. The highlighted one is the one the hand is making.');
    say(make('li', {}, steps), 'Switch the ', 'signal', '. Raw sensor is meant to shake: that is the noise the filter takes out.');

    var stage = make('div', { 'class': 'glove' }, box);
    var slot = make('div', {}, stage), view = null;
    try { view = hand3d(slot); } catch (e) { if (window.console) console.warn(e); }
    if (!view) view = handFlat(slot);

    var chart = draw('svg', { viewBox: '0 0 330 220', role: 'img', 'aria-label': 'Chart of the index finger sensor, raw and filtered' }, stage);
    draw('text', { 'class': 'lab', x: 4, y: 18 }, chart, 'index finger sensor');
    var raw = draw('polyline', { 'class': 'trace-raw' }, chart);
    var fit = draw('polyline', { 'class': 'trace-fit' }, chart);
    draw('text', { 'class': 'lab', x: 4, y: 212 }, chart, 'thick line: filtered');

    var target = POSES.Open.slice(), truth = target.slice();
    var est = target.slice(), err = [1, 1, 1, 1, 1], seen = target.slice();
    var filtered = false, held = false, turned = false, clock = 0, sample = 0;
    var yaw = FRONT.yaw, pitch = FRONT.pitch;
    var logs = { raw: [], fit: [] };

    /* two of these rows have a pressed button, so each says what it sets */
    function named(row, name) {
      row.insertBefore(make('span', { 'class': 'demo-name', 'aria-hidden': 'true' }, null, name), row.firstChild);
      return row;
    }
    var names = Object.keys(POSES);
    var pose = choice(box, 'Pose', names, function (i) { held = true; target = POSES[names[i]].slice(); wake(); });
    pose.set(-1);                              /* none yet: it opens with a slow wave */
    named(pose.row, 'pose');
    named(choice(box, 'Signal', ['Raw sensor', 'Kalman filtered'], function (i) { filtered = i === 1; wake(); }).row, 'signal');
    var turns = named(make('div', { 'class': 'demo-row', role: 'group', 'aria-label': 'View' }, box), 'view');
    if (view.turn) {
      say(make('li', {}, steps), 'Drag the hand to ', 'turn', ' it, or use the turn buttons.');
      key(turns, 'Turn left', function () { spin(yaw - 0.5, pitch); });
      key(turns, 'Turn right', function () { spin(yaw + 0.5, pitch); });
      key(turns, 'Reset view', function () { spin(FRONT.yaw, FRONT.pitch); });
    }
    var pause = key(turns, 'Pause', function () { if (loop.running()) rest(); else wake(); });

    function show() {
      if (view.turn) view.turn(yaw, pitch);
      view.paint(filtered ? est : seen);
    }
    function spin(y, p) {
      turned = true;
      yaw = y; pitch = Math.max(-1.2, Math.min(1.2, p));
      show();
    }

    /* Dragging turns it, and passing over it does nothing. On a touch
       screen up and down still scrolls the page. */
    var grip = null;
    view.el.addEventListener('pointerdown', function (e) {
      if (!view.turn) return;
      grip = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch };
      view.el.setPointerCapture(e.pointerId);
    });
    ['pointerup', 'pointercancel'].forEach(function (t) {
      view.el.addEventListener(t, function () { grip = null; });
    });
    view.el.addEventListener('pointermove', function (e) {
      if (!grip) return;
      spin(grip.yaw + (e.clientX - grip.x) * 0.011,
        grip.pitch + (e.pointerType === 'touch' ? 0 : (e.clientY - grip.y) * 0.009));
    });

    function line(el, list) {
      el.setAttribute('points', list.map(function (v, i) {
        return (4 + i * 2.7).toFixed(1) + ',' + (178 - Math.max(-0.12, Math.min(1.12, v)) * 130).toFixed(1);
      }).join(' '));
    }

    function step(dt) {
      clock += dt; sample += dt;
      if (!held) {                             /* a slow wave until someone takes over */
        target = target.map(function (_, i) { return 0.38 + 0.38 * Math.sin(clock * 1.2 - i * 0.7); });
      }
      if (!turned) yaw = FRONT.yaw + 0.75 * Math.sin(clock * 0.45);
      truth = truth.map(function (v, i) { return v + (target[i] - v) * Math.min(1, dt * 9); });
      if (sample >= 1 / 30) {
        sample = 0;
        for (var i = 0; i < 5; i++) {
          seen[i] = truth[i] + gauss() * Math.sqrt(R) * 0.7;
          /* one-dimensional Kalman filter: predict, then correct by how
             much the sensor is trusted against the running estimate */
          err[i] += Q;
          var gain = err[i] / (err[i] + R);
          est[i] += gain * (seen[i] - est[i]);
          err[i] *= 1 - gain;
        }
        logs.raw.push(seen[1]); logs.fit.push(est[1]);
        if (logs.raw.length > 120) { logs.raw.shift(); logs.fit.shift(); }
        line(raw, logs.raw); line(fit, logs.fit);
      }
      show();
    }

    var loop = ticker(box, step);
    function wake() { loop.start(); pause.textContent = 'Pause'; }
    function rest() { loop.stop(); pause.textContent = 'Run'; }

    /* the browser may take the drawing context back at any time */
    view.el.addEventListener('webglcontextlost', function () {
      slot.replaceChildren();
      view = handFlat(slot);
      show();
    });
    window.addEventListener('resize', show);
    show();
    if (calm) rest(); else wake();
  };

  /* --- MIPS CPU: the multi-cycle control states --------------- */

  DEMOS.cpu = function (box) {
    var PARTS = { pc: [20, 130, 90, 'PC'], mem: [170, 110, 130, 'Memory'], ir: [370, 50, 110, 'IR'],
      mdr: [370, 200, 110, 'MDR'], reg: [550, 110, 130, 'Registers'], alu: [760, 110, 110, 'ALU'] };
    var WIRES = {
      pcmem: 'M110 155H170', memir: 'M300 140H335V75H370', memmdr: 'M300 175H335V225H370',
      irreg: 'M480 75H515V140H550', mdrreg: 'M480 225H515V175H550', regalu: 'M680 155H760',
      alupc: 'M815 110V20H65V130', alumem: 'M800 200V285H235V200', alureg: 'M840 200V310H615V200'
    };
    /* each state: its name, the parts and wires in use, what happens */
    var FETCH = ['Fetch', 'pc mem ir alu', 'pcmem memir alupc', 'Read the instruction at PC into IR, and add 4 to PC.'];
    function decode(what) { return ['Decode', 'ir reg', 'irreg', what]; }
    var SETS = [
      ['add $t2, $t0, $t1', [FETCH, decode('Read $t0 and $t1 from the register file.'),
        ['Execute', 'reg alu', 'regalu', 'The ALU adds the two values.'],
        ['Writeback', 'alu reg', 'alureg', 'Write the sum into $t2.']]],
      ['lw $t0, 8($sp)', [FETCH, decode('Read the base address, $sp, from the register file.'),
        ['Execute', 'reg alu', 'regalu', 'The ALU adds the offset, 8, to the base.'],
        ['Memory', 'alu mem mdr', 'alumem memmdr', 'Read memory at that address into MDR.'],
        ['Writeback', 'mdr reg', 'mdrreg', 'Copy MDR into $t0.']]],
      ['beq $t0, $t1, loop', [FETCH, decode('Read both registers, and work out the branch target.'),
        ['Execute', 'reg alu pc', 'regalu alupc', 'The ALU subtracts. If the result is zero, PC takes the target.']]]
    ];
    var which = 0, at = 0;

    choice(box, 'Instruction', SETS.map(function (s) { return s[0]; }), function (i) { which = i; at = 0; paint(); });
    var svg = draw('svg', { viewBox: '0 0 890 325', role: 'img', 'aria-label': 'Datapath of a multi-cycle processor' }, box);
    var wires = {}, parts = {};
    Object.keys(WIRES).forEach(function (w) { wires[w] = draw('path', { 'class': 'wire', d: WIRES[w] }, svg); });
    Object.keys(PARTS).forEach(function (p) {
      var q = PARTS[p], tall = p === 'pc' || p === 'ir' || p === 'mdr' ? 50 : 90;
      var g = parts[p] = draw('g', { 'class': 'part' }, svg);
      draw('rect', { x: q[0], y: q[1], width: q[2], height: tall, rx: 3 }, g);
      draw('text', { x: q[0] + q[2] / 2, y: q[1] + tall / 2 + 5 }, g, q[3]);
    });
    var states = make('ol', { 'class': 'states', 'aria-hidden': 'true' }, box);
    var line = make('p', { 'class': 'demo-say', 'aria-live': 'polite' }, box);
    var row = make('div', { 'class': 'demo-row' }, box);
    var next = key(row, 'Next cycle', function () {
      at = (at + 1) % SETS[which][1].length;
      paint();
    });

    function paint() {
      var list = SETS[which][1], s = list[at];
      states.replaceChildren();
      list.forEach(function (x, i) { make('li', i === at ? { 'class': 'is-on' } : {}, states, x[0]); });
      Object.keys(parts).forEach(function (p) { parts[p].classList.toggle('is-on', s[1].split(' ').indexOf(p) > -1); });
      Object.keys(wires).forEach(function (w) { wires[w].classList.toggle('is-on', s[2].split(' ').indexOf(w) > -1); });
      say(line, 'Cycle ' + (at + 1) + ' of ' + list.length + ', ', s[0].toLowerCase(), '. ' + s[3]);
      next.textContent = at === list.length - 1 ? 'Next instruction' : 'Next cycle';
    }
    paint();
  };

  /* --- start ------------------------------------------------- */

  [].forEach.call(document.querySelectorAll('[data-demo]'), function (sec) {
    var build = DEMOS[sec.getAttribute('data-demo')];
    if (!build || !('IntersectionObserver' in window)) return;
    sec.hidden = false;
    /* a demo that fails must not leave half of itself on the page */
    try { build(sec.querySelector('.demo-box')); }
    catch (e) { sec.hidden = true; if (window.console) console.error(e); }
  });
})();
