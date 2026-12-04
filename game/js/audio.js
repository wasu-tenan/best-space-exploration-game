'use strict';
/* VesperAudio — tiny synthesized bleeps over WebAudio. No sound files,
   nothing fetched; the context starts on the first user gesture. */

var VesperAudio = (function () {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock: ensure,
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    blip: function () { tone(660, 0.09, 'sine', 0.05); },
    scan: function () { tone(440, 0.25, 'sine', 0.06); tone(880, 0.35, 'sine', 0.05, 0.18); },
    discover: function () { tone(523, 0.22, 'triangle', 0.09); tone(659, 0.22, 'triangle', 0.09, 0.12); tone(784, 0.4, 'triangle', 0.09, 0.24); },
    dock: function () { tone(330, 0.15, 'sine', 0.06); tone(494, 0.3, 'sine', 0.06, 0.12); },
    alarm: function () { tone(196, 0.3, 'square', 0.04); tone(196, 0.3, 'square', 0.04, 0.35); },
    complete: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.09, i * 0.16); }); },
  };
})();
