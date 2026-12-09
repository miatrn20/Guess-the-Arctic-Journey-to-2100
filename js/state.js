/**
 * Shared visualization state for Guess the Arctic.
 * Chapters read/write through this single source of truth.
 */
(function (global) {
  const SCENARIOS = {
    low: {
      key: 'low',
      experiment: 'ssp126',
      label: 'SSP1-2.6 · Low emissions',
      short: 'Low',
      plain: 'Strong mitigation — emissions fall sharply this century.',
      color: '#208ed1',
    },
    mid: {
      key: 'mid',
      experiment: 'ssp245',
      label: 'SSP2-4.5 · Middle emissions',
      short: 'Middle',
      plain: 'Middle of the road — some mitigation, emissions stabilize.',
      color: '#ee8a48',
    },
    high: {
      key: 'high',
      experiment: 'ssp585',
      label: 'SSP5-8.5 · High emissions',
      short: 'High',
      plain: 'Fossil-fuel intensive — emissions keep rising.',
      color: '#ce4a6e',
    },
  };

  const YEAR_MIN = 2015;
  const YEAR_MAX = 2100;

  const state = {
    selectedYear: 2050,
    selectedScenario: 'high',
    selectedLocation: null, // { i, j, lat, lon, cellIndex, name? } or null
    hoveredLocation: null,
  };

  const listeners = new Set();

  function clampYear(y) {
    const n = Math.round(Number(y));
    return Math.max(YEAR_MIN, Math.min(YEAR_MAX, n));
  }

  function notify(changed) {
    listeners.forEach((fn) => {
      try {
        fn(getState(), changed);
      } catch (err) {
        console.error('State listener error', err);
      }
    });
  }

  function getState() {
    return {
      selectedYear: state.selectedYear,
      selectedScenario: state.selectedScenario,
      selectedLocation: state.selectedLocation ? { ...state.selectedLocation } : null,
      hoveredLocation: state.hoveredLocation ? { ...state.hoveredLocation } : null,
      scenario: SCENARIOS[state.selectedScenario],
      scenarios: SCENARIOS,
      yearMin: YEAR_MIN,
      yearMax: YEAR_MAX,
    };
  }

  function setYear(year, opts) {
    const next = clampYear(year);
    if (next === state.selectedYear && !(opts && opts.force)) return;
    state.selectedYear = next;
    notify({ year: true });
  }

  function setScenario(key, opts) {
    if (!SCENARIOS[key]) return;
    if (key === state.selectedScenario && !(opts && opts.force)) return;
    state.selectedScenario = key;
    notify({ scenario: true });
  }

  function setSelectedLocation(loc, opts) {
    const same =
      (!loc && !state.selectedLocation) ||
      (loc &&
        state.selectedLocation &&
        loc.i === state.selectedLocation.i &&
        loc.j === state.selectedLocation.j);
    if (same && !(opts && opts.force)) return;
    state.selectedLocation = loc
      ? { i: loc.i, j: loc.j, lat: loc.lat, lon: loc.lon, cellIndex: loc.cellIndex, name: loc.name || null }
      : null;
    notify({ location: true });
  }

  function clearSelectedLocation() {
    setSelectedLocation(null);
  }

  function setHoveredLocation(loc) {
    const same =
      (!loc && !state.hoveredLocation) ||
      (loc &&
        state.hoveredLocation &&
        loc.i === state.hoveredLocation.i &&
        loc.j === state.hoveredLocation.j);
    if (same) return;
    state.hoveredLocation = loc
      ? { i: loc.i, j: loc.j, lat: loc.lat, lon: loc.lon, cellIndex: loc.cellIndex }
      : null;
    notify({ hover: true });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  global.ArcticState = {
    getState,
    setYear,
    setScenario,
    setSelectedLocation,
    clearSelectedLocation,
    setHoveredLocation,
    subscribe,
    SCENARIOS,
    YEAR_MIN,
    YEAR_MAX,
  };
})(window);
