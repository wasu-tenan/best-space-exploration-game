'use strict';
/* main.js — Vesper Reach. Game state, the loop, input, camera, autopilot,
   docking, harvest, scan resolution, objectives, win/lose, and all the
   canvas drawing. Plain classic scripts, no build step, no network. */

(function () {
  var SOL_SECONDS = 15;
  var SUPPLY_DRAIN = 0.35; // supplies per second
  var HARVEST_RANGE = 120;
  var DOCK_RANGE = 130;
  var DOCK_MAX_SPEED = 90;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var hud = bindHud(document);
  var system = buildSystem(VESPER_SEED);
  var scanner = createScanner();
  var state = null;
  var keys = {};
  var mouse = { x: 0, y: 0 };
  var camera = { x: 0, y: 0, zoom: 1 };
  var chartMode = false;
  var lastHudUpdate = 0;
  var dockedLogged = false;

  function newState() {
    var sp = stationPosition(system);
    return {
      mode: 'title',
      ship: createShip(sp.x + 40, sp.y + 90),
      system: system,
      log: createMissionLog(40),
      ore: 12,
      oreMined: 0,
      fragments: 0,
      mapUpgrade: false,
      supplies: 100,
      elapsed: 0,
      sol: 1,
      clock: '00:00',
      discoveries: 0,
      docked: false,
      started: false,
    };
  }

  state = newState();
  logAdd(state.log, 1, 'Expedition log opened. Waystation Kestrel, Veyr Reach.', 'info');
  logAdd(state.log, 1, 'Brief: chart all 6 worlds, find the lost beacon, come home.', 'info');

  /* ---------- helpers ---------- */

  function resize() {
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function screenToWorld(sx, sy) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    return {
      x: (sx - w / 2) / camera.zoom + camera.x,
      y: (sy - h / 2) / camera.zoom + camera.y,
    };
  }

  function worldToScreen(wx, wy) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    return {
      x: (wx - camera.x) * camera.zoom + w / 2,
      y: (wy - camera.y) * camera.zoom + h / 2,
    };
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function nearestScannable(maxRange) {
    var best = null, bestD = maxRange;
    systemBodies(system).forEach(function (b) {
      if (b.kind === 'node') return; // nodes are harvested, not scanned
      if (b.kind === 'planet' && b.ref.charted) return;
      if (b.kind === 'derelict' && b.ref.scanned) return;
      if (b.kind === 'anomaly' && b.ref.scanned) return;
      var d = dist(state.ship, b);
      if (d < bestD) { bestD = d; best = b; }
    });
    return best;
  }

  function revealBeacon(how) {
    if (system.beacon.revealed) return;
    system.beacon.revealed = true;
    state.discoveries++;
    logAdd(state.log, state.sol, 'BEACON LOCATED — ' + how + ' Its last fix is on the chart.', 'discovery');
    hud.banner('THE LOST BEACON — LOCATED', 'A gold marker now burns on your chart. Fly to it.');
    VesperAudio.discover();
  }

  /* ---------- scan resolution ---------- */

  function resolveScan(body) {
    var ship = state.ship;
    if (body.kind === 'planet') {
      var p = body.ref;
      if (p.charted) return;
      p.charted = true;
      state.discoveries++;
      logAdd(state.log, state.sol, 'Charted ' + p.name + ' — ' + p.flavor, 'discovery');
      hud.banner('WORLD CHARTED — ' + p.name.toUpperCase(), p.flavor);
      VesperAudio.discover();
      if (p.richness >= 0.5 && !p.nodeRevealed) {
        p.nodeRevealed = true;
        var a = p.angle + 0.35;
        system.nodes.push({
          kind: 'node', name: 'Ore seam at ' + p.name, radius: 18,
          x: Math.cos(a) * (p.orbitR + 90), y: Math.sin(a) * (p.orbitR + 90),
          ore: 14, depleted: false,
        });
        logAdd(state.log, state.sol, 'Scan picked up an ore seam near ' + p.name + ' — marked on the chart.', 'info');
      }
      var charted = system.planets.filter(function (q) { return q.charted; }).length;
      if (charted === 6) {
        logAdd(state.log, state.sol, 'All six worlds charted. The Reach is mapped — now find the beacon.', 'discovery');
      }
    } else if (body.kind === 'derelict') {
      var d = body.ref;
      if (d.scanned) return;
      d.scanned = true;
      state.discoveries++;
      if (d.gift === 'map') {
        state.mapUpgrade = true;
        logAdd(state.log, state.sol, 'Boarded the ' + d.name + ' — its chart-room still holds the beacon’s last fix.', 'discovery');
        revealBeacon('the derelict chart-room gave up its fix');
      } else if (d.gift === 'fuel') {
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + 30);
        logAdd(state.log, state.sol, 'Boarded the ' + d.name + ' — a sealed fuel cache. +30 fuel.', 'discovery');
        hud.banner('FUEL CACHE RECOVERED', '+30 fuel from the ' + d.name + '.');
        VesperAudio.discover();
      } else {
        state.ore += 15;
        logAdd(state.log, state.sol, 'Boarded the ' + d.name + ' — salvageable ore in the hold. +15 ore.', 'discovery');
        hud.banner('SALVAGE RECOVERED', '+15 ore from the ' + d.name + '.');
        VesperAudio.discover();
      }
    } else if (body.kind === 'anomaly') {
      var an = body.ref;
      if (an.scanned) return;
      an.scanned = true;
      state.fragments++;
      state.discoveries++;
      state.ore += 5;
      logAdd(state.log, state.sol, 'Anomaly resolved — a signal fragment (' + state.fragments + '/2) and +5 ore.', 'discovery');
      if (state.fragments >= 2) {
        revealBeacon('two signal fragments triangulated it');
      } else {
        hud.banner('SIGNAL FRAGMENT ' + state.fragments + '/2', 'One more fragment will triangulate the beacon.');
        VesperAudio.discover();
      }
    } else if (body.kind === 'beacon') {
      var b = body.ref;
      if (b.found) return;
      b.found = true;
      state.discoveries++;
      logAdd(state.log, state.sol, 'THE LOST BEACON — found. Its light is still burning after all these years.', 'discovery');
      missionComplete();
    } else if (body.kind === 'station') {
      logAdd(state.log, state.sol, 'Waystation Kestrel — dock close and slow to refuel and restock.', 'info');
      hud.banner('WAYSTATION KESTREL', 'Dock close and slow to refuel and restock.');
      VesperAudio.dock();
    }
  }

  function harvest(nodeBody) {
    var n = nodeBody.ref;
    if (n.depleted) return;
    var got = n.ore;
    n.depleted = true;
    state.ore += got;
    state.oreMined += got;
    logAdd(state.log, state.sol, 'Mined ' + nodeBody.name + ' — +' + got + ' ore.', 'info');
    hud.banner('ORE MINED +' + got, nodeBody.name + ' depleted.');
    VesperAudio.blip();
  }

  function missionComplete() {
    state.mode = 'complete';
    VesperAudio.complete();
    var charted = system.planets.filter(function (p) { return p.charted; }).length;
    var stats = 'Sols: ' + state.sol + '  ·  Worlds charted: ' + charted + '/6  ·  Ore mined: ' +
      state.oreMined + '  ·  Discoveries: ' + state.discoveries + '  ·  Fuel left: ' +
      Math.round(state.ship.fuel) + '%';
    hud.showComplete(stats);
    logAdd(state.log, state.sol, 'MISSION COMPLETE — the beacon is found. Kestrel, we are coming home.', 'discovery');
  }

  function missionFailed(reason) {
    state.mode = 'failed';
    VesperAudio.alarm();
    hud.showFailed(reason);
    logAdd(state.log, state.sol, 'MISSION FAILED — ' + reason, 'alarm');
  }

  /* ---------- input ---------- */

  function startGame() {
    state.mode = 'playing';
    state.started = true;
    hud.hideScreens();
    VesperAudio.unlock();
    logAdd(state.log, state.sol, 'Undocked. Kestrel’s Dart is away.', 'info');
  }

  function restart() {
    system = buildSystem(VESPER_SEED);
    scanner = createScanner();
    chartMode = false;
    hud.setChartHint(false);
    state = newState();
    logAdd(state.log, 1, 'Expedition log opened. Waystation Kestrel, Veyr Reach.', 'info');
    logAdd(state.log, 1, 'Brief: chart all 6 worlds, find the lost beacon, come home.', 'info');
    startGame();
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', function () {
    state.mode = 'playing'; hud.hideScreens();
  });
  document.getElementById('btn-restart-pause').addEventListener('click', restart);
  document.getElementById('btn-restart-complete').addEventListener('click', restart);
  document.getElementById('btn-restart-failed').addEventListener('click', restart);
  document.getElementById('btn-mute').addEventListener('click', function (e) {
    var m = VesperAudio.toggleMute();
    e.target.textContent = m ? 'SOUND OFF' : 'SOUND ON';
  });
  document.getElementById('btn-chart').addEventListener('click', toggleChart);

  function toggleChart() {
    if (state.mode !== 'playing') return;
    chartMode = !chartMode;
    hud.setChartHint(chartMode);
    VesperAudio.blip();
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key.indexOf('Arrow') === 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key === 'm' || e.key === 'M') toggleChart();
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (state.mode === 'playing') { state.mode = 'paused'; hud.showPause(); }
      else if (state.mode === 'paused') { state.mode = 'playing'; hud.hideScreens(); }
    }
    if (e.key === 'r' || e.key === 'R') {
      if (state.mode === 'complete' || state.mode === 'failed' || state.mode === 'paused') restart();
    }
    if (e.key === 'Enter' && state.mode === 'title') startGame();
    if (e.key === ' ' && state.mode === 'playing') {
      var near = nearestScannable(SCAN_RANGE);
      if (near && !scanner.active) {
        scannerStart(scanner, near);
        VesperAudio.scan();
        logAdd(state.log, state.sol, 'Scan pulse out — reading ' + near.name + '…', 'info');
      }
    }
    if ((e.key === 'e' || e.key === 'E') && state.mode === 'playing') {
      var node = null, bestD = HARVEST_RANGE;
      system.nodes.forEach(function (n) {
        if (n.depleted) return;
        var d = dist(state.ship, n);
        if (d < bestD) { bestD = d; node = n; }
      });
      if (node) harvest({ kind: 'node', ref: node, name: node.name, x: node.x, y: node.y, radius: node.radius });
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  canvas.addEventListener('mousemove', function (e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });

  canvas.addEventListener('click', function (e) {
    if (state.mode !== 'playing') return;
    VesperAudio.unlock();
    var r = canvas.getBoundingClientRect();
    var w = screenToWorld(e.clientX - r.left, e.clientY - r.top);
    var ship = state.ship;
    var hit = null, hitD = 1e9;
    systemBodies(system).forEach(function (b) {
      var d = Math.hypot(w.x - b.x, w.y - b.y);
      var tol = b.radius + 34;
      if (d < tol && d < hitD) { hitD = d; hit = b; }
    });
    if (hit) {
      ship.waypoint = { x: hit.x, y: hit.y };
      ship.autoTarget = hit;
      hud.setHint('Course set: ' + hit.name + ' — autopilot engaged. Space scans on arrival.');
    } else {
      ship.waypoint = { x: w.x, y: w.y };
      ship.autoTarget = null;
      hud.setHint('Waypoint set — autopilot engaged. Click a body to fly to it.');
    }
    VesperAudio.blip();
  });

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (chartMode) return;
    camera.zoom = Math.max(0.5, Math.min(1.7, camera.zoom * (e.deltaY > 0 ? 0.92 : 1.09)));
  }, { passive: false });

  /* ---------- update ---------- */

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.elapsed += dt;
    state.sol = Math.floor(state.elapsed / SOL_SECONDS) + 1;
    var solT = state.elapsed % SOL_SECONDS;
    var hh = Math.floor((solT / SOL_SECONDS) * 24);
    var mm = Math.floor((((solT / SOL_SECONDS) * 24) - hh) * 60);
    state.clock = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    state.supplies = Math.max(0, state.supplies - SUPPLY_DRAIN * dt);

    system.planets.forEach(function (p) { p.angle += p.orbitSpeed * dt; });

    var ship = state.ship;
    var manual = false;
    var tx = 0, ty = 0;
    if (keys['w'] || keys['arrowup']) { ty -= 1; manual = true; }
    if (keys['s'] || keys['arrowdown']) { ty += 1; manual = true; }
    if (keys['a'] || keys['arrowleft']) { tx -= 1; manual = true; }
    if (keys['d'] || keys['arrowright']) { tx += 1; manual = true; }
    if (manual) {
      ship.waypoint = null;
      ship.autoTarget = null;
      shipThrust(ship, tx, ty, dt);
    } else if (ship.waypoint) {
      var wp = ship.waypoint;
      var d = Math.hypot(wp.x - ship.x, wp.y - ship.y);
      var speed = Math.hypot(ship.vx, ship.vy);
      if (d < 70) {
        if (speed > 25) shipBrake(ship, dt);
        else {
          ship.vx = 0; ship.vy = 0;
          ship.waypoint = null;
          if (ship.autoTarget) {
            var t = ship.autoTarget;
            ship.autoTarget = null;
            var td = Math.hypot(t.x - ship.x, t.y - ship.y);
            if (t.kind === 'station') { /* docking handled below */ }
            else if (t.kind === 'node') { if (td < HARVEST_RANGE) harvest(t); }
            else if (td < SCAN_RANGE && !scanner.active) {
              scannerStart(scanner, t);
              VesperAudio.scan();
              logAdd(state.log, state.sol, 'Scan pulse out — reading ' + t.name + '…', 'info');
            }
          }
        }
      } else {
        // Burn toward the waypoint, easing off as we close in.
        var want = Math.min(SHIP_MAX_SPEED, 90 + d * 0.55);
        var dx = wp.x - ship.x, dy = wp.y - ship.y;
        var dl = Math.hypot(dx, dy);
        var vxWant = (dx / dl) * want, vyWant = (dy / dl) * want;
        var dvx = vxWant - ship.vx, dvy = vyWant - ship.vy;
        var dv = Math.hypot(dvx, dvy);
        if (dv > 1) {
          // Thrust along the velocity error, scaled so we never overshoot it.
          shipThrust(ship, dvx, dvy, Math.min(dt, dv / SHIP_THRUST));
        }
      }
    }
    shipUpdate(ship, dt);

    // Docking at the station: slow and close refuels (ore pays) and restocks.
    var sp = stationPosition(system);
    var sd = Math.hypot(ship.x - sp.x, ship.y - sp.y);
    var spd = Math.hypot(ship.vx, ship.vy);
    state.docked = sd < DOCK_RANGE && spd < DOCK_MAX_SPEED;
    if (state.docked) {
      if (!dockedLogged) {
        dockedLogged = true;
        logAdd(state.log, state.sol, 'Docked at Waystation Kestrel — refuelling and restocking.', 'info');
        VesperAudio.dock();
      }
      if (ship.fuel < ship.maxFuel && state.ore > 0) {
        var add = Math.min(22 * dt, ship.maxFuel - ship.fuel);
        var cost = add * 0.12;
        if (state.ore >= cost) {
          ship.fuel += add;
          state.ore -= cost;
        }
      }
      state.supplies = Math.min(100, state.supplies + 6 * dt);
      hud.setDock('DOCKED — refuelling & restocking');
    } else {
      dockedLogged = false;
      hud.setDock('');
    }

    // Scan completion.
    var done = scannerUpdate(scanner, dt);
    if (done) resolveScan(done);

    // Stranded: out of fuel for too long.
    if (ship.fuel <= 0 && !state.docked) {
      ship.strandedTimer += dt;
      if (ship.strandedTimer > 10) {
        missionFailed('Out of fuel, adrift in the dark. The Dart never came home.');
      }
    } else {
      ship.strandedTimer = 0;
    }
    if (state.supplies <= 0) {
      missionFailed('Supplies exhausted. The expedition is called off.');
    }

    // Camera follows the ship (or the whole system in chart mode).
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (chartMode) {
      camera.zoom = Math.min(w, h) / (WORLD_RADIUS * 2 + 260);
      camera.x = 0; camera.y = 0;
    } else {
      camera.x += (ship.x - camera.x) * Math.min(1, dt * 4);
      camera.y += (ship.y - camera.y) * Math.min(1, dt * 4);
    }

    // Hint line.
    if (state.mode === 'playing') {
      var charted = system.planets.filter(function (p) { return p.charted; }).length;
      if (scanner.active) hud.setHint('Scanning… hold position.');
      else if (state.docked) hud.setHint('Docked — refuelling & restocking. Click a world to set course.');
      else if (system.beacon.revealed && !system.beacon.found) hud.setHint('The beacon is on your chart (gold). Fly to it — M for star chart.');
      else if (charted < 6) hud.setHint('Click a planet to fly to it — Space scans in range. M for star chart, P to pause.');
      else hud.setHint('All worlds charted — scan a derelict or an anomaly to find the beacon.');
    }
  }

  /* ---------- render ---------- */

  function drawGlow(x, y, r, color, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawBodyLabel(text, x, y, color) {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color || '#cfe3ff';
    ctx.fillText(text, x, y);
  }

  function drawPlanet(p, t) {
    var pos = planetPosition(p);
    var g = ctx.createRadialGradient(pos.x - p.radius * 0.35, pos.y - p.radius * 0.35, p.radius * 0.1, pos.x, pos.y, p.radius);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.color2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    if (p.ring) {
      ctx.strokeStyle = 'rgba(220,220,240,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, p.radius * 1.7, p.radius * 0.45, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Orbit ring.
    ctx.strokeStyle = 'rgba(160,190,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, p.orbitR, 0, Math.PI * 2);
    ctx.stroke();
    drawBodyLabel(p.name + (p.charted ? ' ✓' : ''), pos.x, pos.y - p.radius - 10, p.charted ? '#8affb0' : '#cfe3ff');
    if (!p.charted && camera.zoom > 0.55) {
      ctx.strokeStyle = 'rgba(207,227,255,0.5)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, p.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawStation(t) {
    var sp = stationPosition(system);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(t * 0.25);
    ctx.fillStyle = '#d8dee9';
    ctx.fillRect(-16, -4, 32, 8);
    ctx.fillRect(-4, -16, 8, 32);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawBodyLabel('Waystation Kestrel', sp.x, sp.y - 30, '#ffd9a0');
    if (state.docked) {
      ctx.strokeStyle = 'rgba(138,255,176,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 40 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawDerelict(d, t) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.fillStyle = '#5a5f6b';
    ctx.beginPath();
    ctx.moveTo(-22, -7); ctx.lineTo(14, -7); ctx.lineTo(22, 0); ctx.lineTo(14, 7); ctx.lineTo(-22, 7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(-14, -11, 10, 5);
    ctx.restore();
    if (!d.scanned) {
      var blink = (Math.sin(t * 3) + 1) / 2;
      ctx.fillStyle = 'rgba(255,80,80,' + (0.3 + blink * 0.7) + ')';
      ctx.beginPath();
      ctx.arc(d.x + 12, d.y - 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBodyLabel(d.name + (d.scanned ? ' ✓' : ''), d.x, d.y - 32, d.scanned ? '#8affb0' : '#ff9d9d');
  }

  function drawNode(n, t) {
    ctx.fillStyle = '#9a8a6a';
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6a5f4a';
    ctx.beginPath();
    ctx.arc(n.x - 6, n.y - 4, 6, 0, Math.PI * 2);
    ctx.arc(n.x + 7, n.y + 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd24b';
    ctx.beginPath();
    ctx.arc(n.x + 3, n.y - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
    drawBodyLabel(n.name + ' (' + n.ore + ' ore)', n.x, n.y - n.radius - 8, '#ffe9a8');
  }

  function drawAnomaly(a, t) {
    var pulse = 1 + Math.sin(t * 2.5 + a.phase) * 0.25;
    drawGlow(a.x, a.y, 60 * pulse, 'rgba(190,120,255,0.55)', 0.7);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(t * 0.6 + a.phase);
    ctx.strokeStyle = '#d9a7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14 * pulse); ctx.lineTo(10 * pulse, 0); ctx.lineTo(0, 14 * pulse); ctx.lineTo(-10 * pulse, 0);
    ctx.closePath(); ctx.stroke();
    ctx.restore();
    drawBodyLabel(a.name, a.x, a.y - 30, '#d9a7ff');
  }

  function drawBeacon(t) {
    var b = system.beacon;
    if (!b.revealed) return;
    var pulse = 1 + Math.sin(t * 3) * 0.3;
    drawGlow(b.x, b.y, 110 * pulse, 'rgba(255,210,75,0.6)', 0.8);
    ctx.fillStyle = '#ffd24b';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 18 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    drawBodyLabel('THE LOST BEACON', b.x, b.y - 32, '#ffd24b');
  }

  function drawShip(t) {
    var ship = state.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (ship.flame > 0.05) {
      var fl = 16 + ship.flame * 16 + Math.sin(t * 40) * 3;
      var fg = ctx.createLinearGradient(0, 8, 0, 8 + fl);
      fg.addColorStop(0, 'rgba(255,220,120,0.95)');
      fg.addColorStop(0.5, 'rgba(255,140,60,0.8)');
      fg.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-5, 8); ctx.lineTo(0, 8 + fl); ctx.lineTo(5, 8);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(0, 5); ctx.lineTo(-11, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4b8ac9';
    ctx.beginPath();
    ctx.arc(0, -5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Ship label + waypoint line.
    if (ship.waypoint) {
      ctx.strokeStyle = 'rgba(138,255,176,0.55)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(ship.waypoint.x, ship.waypoint.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#8affb0';
      ctx.beginPath();
      ctx.arc(ship.waypoint.x, ship.waypoint.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ship.waypoint.x - 14, ship.waypoint.y); ctx.lineTo(ship.waypoint.x + 14, ship.waypoint.y);
      ctx.moveTo(ship.waypoint.x, ship.waypoint.y - 14); ctx.lineTo(ship.waypoint.x, ship.waypoint.y + 14);
      ctx.stroke();
    }
  }

  function drawOffscreenArrows() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var targets = [];
    if (system.beacon.revealed && !system.beacon.found) {
      targets.push({ p: system.beacon, color: '#ffd24b', label: 'BEACON' });
    }
    if (state.ship.waypoint) {
      targets.push({ p: state.ship.waypoint, color: '#8affb0', label: '' });
    }
    targets.forEach(function (tg) {
      var s = worldToScreen(tg.p.x, tg.p.y);
      if (s.x > 20 && s.x < w - 20 && s.y > 20 && s.y < h - 20) return;
      var cx = Math.max(30, Math.min(w - 30, s.x));
      var cy = Math.max(30, Math.min(h - 30, s.y));
      var ang = Math.atan2(s.y - cy, s.x - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = tg.color;
      ctx.beginPath();
      ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      if (tg.label) {
        ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = tg.color;
        ctx.fillText(tg.label, cx, cy + 26);
      }
    });
  }

  function render(t) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050914');
    bg.addColorStop(1, '#0a1024');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Starfield (two parallax layers).
    system.stars.forEach(function (s) {
      var par = s.layer === 0 ? 0.45 : 0.8;
      var sx = s.x * par + camera.x * (1 - par);
      var sy = s.y * par + camera.y * (1 - par);
      var tw = 0.5 + 0.5 * Math.sin(t * 1.5 + s.tw);
      ctx.globalAlpha = 0.35 + tw * 0.55;
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(sx, sy, s.r, s.r);
    });
    ctx.globalAlpha = 1;

    // The star Veyr.
    drawGlow(0, 0, 340, 'rgba(255,190,90,0.85)', 0.9);
    var sg = ctx.createRadialGradient(-30, -30, 10, 0, 0, system.star.radius);
    sg.addColorStop(0, '#fff3c9');
    sg.addColorStop(0.55, '#ffb347');
    sg.addColorStop(1, '#e06a1e');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, system.star.radius, 0, Math.PI * 2);
    ctx.fill();
    drawBodyLabel('Veyr', 0, -system.star.radius - 14, '#ffd9a0');

    system.planets.forEach(function (p) { drawPlanet(p, t); });
    drawStation(t);
    system.derelicts.forEach(function (d) { drawDerelict(d, t); });
    system.nodes.forEach(function (n) { if (!n.depleted) drawNode(n, t); });
    system.anomalies.forEach(function (a) { if (!a.scanned) drawAnomaly(a, t); });
    drawBeacon(t);

    // Scan pulse.
    if (scanner.active) {
      var pr = scannerPulseRadius(scanner);
      ctx.strokeStyle = 'rgba(120,220,255,' + Math.max(0, 0.9 - scanner.active.t / SCAN_TIME) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scanner.active.x, scanner.active.y, pr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,220,255,0.35)';
      ctx.beginPath();
      ctx.arc(scanner.active.x, scanner.active.y, pr * 0.7, 0, Math.PI * 2);
      ctx.stroke();
      drawGlow(scanner.active.x, scanner.active.y, 60, 'rgba(120,220,255,0.5)', 0.5);
    }

    drawShip(t);
    ctx.restore();

    if (chartMode) {
      drawChartLabels();
    } else {
      drawOffscreenArrows();
    }
  }

  /* In chart mode the world is tiny, so labels are drawn in screen space
     at a fixed readable size. */
  function drawChartLabels() {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    var labeled = systemBodies(system);
    labeled.push({ kind: 'star', name: 'Veyr', x: 0, y: 0 });
    labeled.forEach(function (b) {
      var s = worldToScreen(b.x, b.y);
      var color = '#cfe3ff';
      if (b.kind === 'planet') color = b.ref.charted ? '#8affb0' : '#cfe3ff';
      else if (b.kind === 'beacon') color = '#ffd24b';
      else if (b.kind === 'station') color = '#ffd9a0';
      else if (b.kind === 'derelict') color = '#ff9d9d';
      else if (b.kind === 'anomaly') color = '#d9a7ff';
      else if (b.kind === 'node') color = '#ffe9a8';
      ctx.fillStyle = color;
      ctx.fillText(b.name, s.x, s.y - 14);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    var ship = state.ship;
    var ss = worldToScreen(ship.x, ship.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ss.x, ss.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KESTREL’S DART', ss.x, ss.y - 14);
  }

  /* ---------- loop ---------- */

  var lastT = 0;
  function frame(ts) {
    var t = ts / 1000;
    var dt = Math.min(0.05, lastT ? t - lastT : 0.016);
    lastT = t;
    update(dt);
    render(t);
    var now = performance.now();
    if (now - lastHudUpdate > 150) {
      lastHudUpdate = now;
      hud.update(state);
    }
    window.__vesperReady = true;
    requestAnimationFrame(frame);
  }

  hud.showTitle();
  hud.update(state);
  requestAnimationFrame(frame);

  /* Debug hook for automated play-testing (own game only). */
  window.VESPER = {
    getState: function () {
      return {
        mode: state.mode,
        fuel: state.ship.fuel,
        ore: state.ore,
        supplies: state.supplies,
        sol: state.sol,
        charted: system.planets.filter(function (p) { return p.charted; }).length,
        beaconRevealed: system.beacon.revealed,
        beaconFound: system.beacon.found,
        fragments: state.fragments,
        mapUpgrade: state.mapUpgrade,
        discoveries: state.discoveries,
        ship: { x: state.ship.x, y: state.ship.y, vx: state.ship.vx, vy: state.ship.vy },
        scannerActive: !!scanner.active,
        logCount: state.log.entries.length,
      };
    },
    screenPosOf: function (name) {
      var found = null;
      systemBodies(system).forEach(function (b) {
        if (b.name === name) found = b;
      });
      if (!found) return null;
      var s = worldToScreen(found.x, found.y);
      return { x: s.x, y: s.y, worldX: found.x, worldY: found.y };
    },
    bodies: function () {
      return systemBodies(system).map(function (b) {
        var s = worldToScreen(b.x, b.y);
        return { kind: b.kind, name: b.name, x: s.x, y: s.y };
      });
    },
  };
})();
