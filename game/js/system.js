'use strict';
/* buildSystem — the star system of Vesper Reach. One star, six chartable
   worlds, a fuel station, derelict hulls, ore nodes, anomalies and the lost
   beacon far out in the dark. Layout is seeded, so the map is the same for
   every pilot on the same seed. */

var VESPER_SEED = 'vesper-reach-7';
var WORLD_RADIUS = 2400;
var SCAN_RANGE = 300;

function buildSystem(seedText) {
  const rng = makeRng(seedText || VESPER_SEED);

  const planets = [
    { name: 'Thren',  orbitR: 520,  angle0: 0.6,  orbitSpeed: 0.0055, radius: 34, color: '#c98a4b', color2: '#8a5a2e', ring: false, richness: 0.35, flavor: 'Rust-red deserts, old rover tracks under the dust.' },
    { name: 'Kessal', orbitR: 760,  angle0: 2.4,  orbitSpeed: 0.0042, radius: 42, color: '#4b8ac9', color2: '#2e5a8a', ring: false, richness: 0.55, flavor: 'Blue shallows over a drowned continent.' },
    { name: 'Ivo',    orbitR: 1020, angle0: 4.4,  orbitSpeed: 0.0034, radius: 28, color: '#9ac94b', color2: '#5a8a2e', ring: true,  richness: 0.70, flavor: 'Jade steppes ringed by a bright dust band.' },
    { name: 'Marrow', orbitR: 1300, angle0: 1.2,  orbitSpeed: 0.0028, radius: 48, color: '#b04b4b', color2: '#6e2e2e', ring: false, richness: 0.45, flavor: 'A cracked furnace world, vents glowing in the dark.' },
    { name: 'Pell',   orbitR: 1620, angle0: 3.5,  orbitSpeed: 0.0023, radius: 30, color: '#c9b44b', color2: '#8a7a2e', ring: true,  richness: 0.85, flavor: 'Amber dunes. The survey drones keep coming back heavy.' },
    { name: 'Ostran', orbitR: 1960, angle0: 5.3,  orbitSpeed: 0.0019, radius: 38, color: '#7a6ac9', color2: '#4a3e8a', ring: false, richness: 0.60, flavor: 'Violet ice fields at the edge of the warm light.' },
  ];
  planets.forEach(function (p) {
    p.kind = 'planet';
    p.charted = false;
    p.nodeRevealed = false;
    p.angle = p.angle0;
  });

  // The fuel station rides with Thren, the innermost world.
  const station = {
    kind: 'station', name: 'Waystation Kestrel', radius: 26,
    offsetAngle: 0.55, offsetR: 130,
  };

  const derelicts = [];
  const derelictNames = ['Hulk of the Meridian', 'Wreck of the Cantor', 'Hull of the Pale Gull'];
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(900, 2050);
    derelicts.push({
      kind: 'derelict', name: derelictNames[i], radius: 24,
      x: Math.cos(a) * r, y: Math.sin(a) * r,
      angle: rng.range(0, Math.PI * 2), scanned: false,
      gift: i === 0 ? 'map' : (i === 1 ? 'fuel' : 'ore'),
    });
  }

  const nodes = [];
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(620, 2100);
    nodes.push({
      kind: 'node', name: 'Ore node ' + (i + 1), radius: 18,
      x: Math.cos(a) * r, y: Math.sin(a) * r,
      ore: rng.int(9, 15), depleted: false,
    });
  }

  const anomalies = [];
  for (let i = 0; i < 4; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(1000, 2200);
    anomalies.push({
      kind: 'anomaly', name: 'Anomaly ' + (i + 1), radius: 20,
      x: Math.cos(a) * r, y: Math.sin(a) * r,
      scanned: false, phase: rng.range(0, Math.PI * 2),
    });
  }

  // The lost beacon waits far beyond Ostran, silent until found.
  const beaconAngle = rng.range(0, Math.PI * 2);
  const beacon = {
    kind: 'beacon', name: 'The Lost Beacon', radius: 22,
    x: Math.cos(beaconAngle) * 2250, y: Math.sin(beaconAngle) * 2250,
    revealed: false, found: false,
  };

  // Background starfield, two parallax layers, seeded.
  const stars = [];
  for (let i = 0; i < 700; i++) {
    stars.push({
      x: rng.range(-WORLD_RADIUS, WORLD_RADIUS),
      y: rng.range(-WORLD_RADIUS, WORLD_RADIUS),
      r: rng.range(0.6, 2.1), layer: i % 2,
      tw: rng.range(0, Math.PI * 2),
    });
  }

  return {
    seed: seedText || VESPER_SEED,
    star: { x: 0, y: 0, radius: 150, name: 'Veyr' },
    planets: planets,
    station: station,
    derelicts: derelicts,
    nodes: nodes,
    anomalies: anomalies,
    beacon: beacon,
    stars: stars,
  };
}

function planetPosition(planet) {
  return {
    x: Math.cos(planet.angle) * planet.orbitR,
    y: Math.sin(planet.angle) * planet.orbitR,
  };
}

function stationPosition(system) {
  const p0 = planetPosition(system.planets[0]);
  const a = system.planets[0].angle + system.station.offsetAngle;
  return {
    x: p0.x + Math.cos(a) * system.station.offsetR,
    y: p0.y + Math.sin(a) * system.station.offsetR,
  };
}

/* Every body the pilot can point at, with its live world position. */
function systemBodies(system) {
  const out = [];
  system.planets.forEach(function (p) {
    const pos = planetPosition(p);
    out.push({ kind: 'planet', ref: p, name: p.name, x: pos.x, y: pos.y, radius: p.radius });
  });
  const sp = stationPosition(system);
  out.push({ kind: 'station', ref: system.station, name: system.station.name, x: sp.x, y: sp.y, radius: system.station.radius });
  system.derelicts.forEach(function (d) {
    out.push({ kind: 'derelict', ref: d, name: d.name, x: d.x, y: d.y, radius: d.radius });
  });
  system.nodes.forEach(function (n) {
    if (!n.depleted) out.push({ kind: 'node', ref: n, name: n.name, x: n.x, y: n.y, radius: n.radius });
  });
  system.anomalies.forEach(function (a) {
    if (!a.scanned) out.push({ kind: 'anomaly', ref: a, name: a.name, x: a.x, y: a.y, radius: a.radius });
  });
  if (system.beacon.revealed && !system.beacon.found) {
    out.push({ kind: 'beacon', ref: system.beacon, name: system.beacon.name, x: system.beacon.x, y: system.beacon.y, radius: system.beacon.radius });
  }
  return out;
}
