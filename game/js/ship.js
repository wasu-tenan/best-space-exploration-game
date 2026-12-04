'use strict';
/* createShip — the survey skiff "Kestrel's Dart". Newtonian drift: thrust
   adds velocity, nothing stops the ship but a counter-burn. Fuel burns
   only while thrusting, so every burn is a decision. */

var SHIP_THRUST = 260;
var SHIP_MAX_SPEED = 320;
var SHIP_FUEL_BURN = 2.4; // fuel per second of thrust
var SHIP_DRAG = 0.10; // gentle drag per second, keeps drift readable

function createShip(x, y) {
  return {
    x: x, y: y, vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: 100, maxFuel: 100,
    thrusting: false, flame: 0,
    waypoint: null, // {x, y} or null
    autoTarget: null, // body to auto-scan on arrival, or null
    strandedTimer: 0,
  };
}

function shipThrust(ship, dirX, dirY, dt) {
  if (ship.fuel <= 0) { ship.thrusting = false; return; }
  const len = Math.hypot(dirX, dirY);
  if (len < 0.001) { ship.thrusting = false; return; }
  const nx = dirX / len, ny = dirY / len;
  ship.vx += nx * SHIP_THRUST * dt;
  ship.vy += ny * SHIP_THRUST * dt;
  ship.fuel = Math.max(0, ship.fuel - SHIP_FUEL_BURN * dt);
  ship.thrusting = true;
  ship.flame = Math.min(1, ship.flame + dt * 6);
  // Turn the nose toward the burn.
  const want = Math.atan2(ny, nx) + Math.PI / 2;
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  ship.angle += diff * Math.min(1, dt * 8);
}

function shipBrake(ship, dt) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < 1) { ship.vx = 0; ship.vy = 0; return; }
  const dec = Math.min(speed, SHIP_THRUST * 0.9 * dt);
  ship.vx -= (ship.vx / speed) * dec;
  ship.vy -= (ship.vy / speed) * dec;
  if (ship.fuel > 0) {
    ship.fuel = Math.max(0, ship.fuel - SHIP_FUEL_BURN * 0.6 * dt);
    ship.thrusting = true;
    ship.flame = Math.min(1, ship.flame + dt * 6);
    const want = Math.atan2(-ship.vy, -ship.vx) + Math.PI / 2;
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, dt * 8);
  }
}

function shipUpdate(ship, dt) {
  const drag = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Keep the skiff inside the charted reach.
  const r = Math.hypot(ship.x, ship.y);
  if (r > WORLD_RADIUS) {
    ship.x = (ship.x / r) * WORLD_RADIUS;
    ship.y = (ship.y / r) * WORLD_RADIUS;
    ship.vx *= -0.3; ship.vy *= -0.3;
  }
  if (!ship.thrusting) ship.flame = Math.max(0, ship.flame - dt * 4);
  ship.thrusting = false;
}
