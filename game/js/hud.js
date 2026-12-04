'use strict';
/* bindHud — the cockpit panels: fuel gauge, ore and supplies figures,
   mission sol, objectives, the mission log, discovery banners and the
   title / pause / complete / failed screens. */

function bindHud(doc) {
  const el = {
    fuelBar: doc.getElementById('fuel-bar'),
    fuelText: doc.getElementById('fuel-text'),
    oreText: doc.getElementById('ore-text'),
    suppliesBar: doc.getElementById('supplies-bar'),
    suppliesText: doc.getElementById('supplies-text'),
    solText: doc.getElementById('sol-text'),
    objectives: doc.getElementById('objectives'),
    logList: doc.getElementById('log-list'),
    banner: doc.getElementById('banner'),
    bannerTitle: doc.getElementById('banner-title'),
    bannerSub: doc.getElementById('banner-sub'),
    hint: doc.getElementById('hint'),
    screenTitle: doc.getElementById('screen-title'),
    screenPause: doc.getElementById('screen-pause'),
    screenComplete: doc.getElementById('screen-complete'),
    screenFailed: doc.getElementById('screen-failed'),
    completeStats: doc.getElementById('complete-stats'),
    failedReason: doc.getElementById('failed-reason'),
    dockStatus: doc.getElementById('dock-status'),
    chartHint: doc.getElementById('chart-hint'),
  };
  let bannerTimer = null;

  function showOnly(screenEl) {
    [el.screenTitle, el.screenPause, el.screenComplete, el.screenFailed].forEach(function (s) {
      if (s) s.classList.toggle('hidden', s !== screenEl);
    });
  }

  return {
    showTitle: function () { showOnly(el.screenTitle); },
    showPause: function () { showOnly(el.screenPause); },
    showComplete: function (statsText) {
      el.completeStats.textContent = statsText;
      showOnly(el.screenComplete);
    },
    showFailed: function (reason) {
      el.failedReason.textContent = reason;
      showOnly(el.screenFailed);
    },
    hideScreens: function () { showOnly(null); },

    update: function (state) {
      const fuelPct = Math.max(0, Math.round((state.ship.fuel / state.ship.maxFuel) * 100));
      el.fuelBar.style.width = fuelPct + '%';
      el.fuelBar.classList.toggle('low', fuelPct <= 25);
      el.fuelText.textContent = 'FUEL ' + fuelPct + '%';
      el.oreText.textContent = 'ORE ' + Math.floor(state.ore) + '  ·  FRAGMENTS ' + state.fragments + '/2';
      const supPct = Math.max(0, Math.round(state.supplies));
      el.suppliesBar.style.width = supPct + '%';
      el.suppliesBar.classList.toggle('low', supPct <= 25);
      el.suppliesText.textContent = 'SUPPLIES ' + supPct + '%';
      el.solText.textContent = 'SOL ' + state.sol + '  ·  ' + state.clock;

      const charted = state.system.planets.filter(function (p) { return p.charted; }).length;
      const items = [
        { done: charted >= 6, text: 'Chart all 6 worlds  (' + charted + '/6)' },
        { done: state.mapUpgrade, text: 'Find the derelict chart-room (map upgrade)' },
        { done: state.system.beacon.found, text: 'Find the lost beacon' },
        { done: state.oreMined >= 40, text: 'Mine 40 ore  (' + Math.min(40, state.oreMined) + '/40)' },
      ];
      el.objectives.innerHTML = items.map(function (it) {
        return '<li class="' + (it.done ? 'done' : '') + '">' + (it.done ? '✓ ' : '○ ') + it.text + '</li>';
      }).join('');

      el.logList.innerHTML = logLatest(state.log, 7).map(function (e) {
        return '<li class="' + e.kind + '"><span class="log-sol">S' + e.sol + '</span> ' + e.text + '</li>';
      }).join('');
    },

    banner: function (title, sub) {
      el.bannerTitle.textContent = title;
      el.bannerSub.textContent = sub || '';
      el.banner.classList.remove('hidden');
      el.banner.classList.remove('pop');
      void el.banner.offsetWidth; // restart the pop animation
      el.banner.classList.add('pop');
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () { el.banner.classList.add('hidden'); }, 4200);
    },

    setHint: function (text) { el.hint.textContent = text; },
    setDock: function (text) {
      el.dockStatus.textContent = text || '';
      el.dockStatus.classList.toggle('hidden', !text);
    },
    setChartHint: function (on) {
      el.chartHint.classList.toggle('hidden', !on);
    },
  };
}
