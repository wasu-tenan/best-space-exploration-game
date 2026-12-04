'use strict';
/* createScanner — the survey scan. A scan is a pulse that leaves the ship,
   washes over the target, and answers a moment later. Scans only resolve
   inside SCAN_RANGE, so the pilot has to fly the route first. */

var SCAN_TIME = 1.4; // seconds from pulse to answer

function createScanner() {
  return { active: null }; // {target, t, x, y}
}

function scannerStart(scanner, target) {
  scanner.active = { target: target, t: 0, x: target.x, y: target.y };
}

function scannerCancel(scanner) {
  scanner.active = null;
}

/* Returns the finished target when a pulse completes, else null. */
function scannerUpdate(scanner, dt) {
  if (!scanner.active) return null;
  scanner.active.t += dt;
  if (scanner.active.t >= SCAN_TIME) {
    const target = scanner.active.target;
    scanner.active = null;
    return target;
  }
  return null;
}

function scannerPulseRadius(scanner) {
  if (!scanner.active) return 0;
  const p = scanner.active.t / SCAN_TIME;
  return 20 + p * 340;
}
