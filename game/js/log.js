'use strict';
/* createMissionLog — the ship's log. Every discovery lands here with the
   mission sol it happened on, newest first, capped so the panel stays
   readable. */

function createMissionLog(maxEntries) {
  return { entries: [], max: maxEntries || 40 };
}

function logAdd(log, sol, text, kind) {
  log.entries.unshift({ sol: sol, text: text, kind: kind || 'info' });
  if (log.entries.length > log.max) log.entries.length = log.max;
}

function logLatest(log, count) {
  return log.entries.slice(0, count || 7);
}
