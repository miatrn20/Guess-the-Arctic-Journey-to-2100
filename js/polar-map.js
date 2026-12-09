/**
 * Chapter 02 — Arctic polar temperature map (D3 + Canvas).
 */
(function (global) {
  const SIZE = 620;
  const CX = 310;
  const CY = 310;
  const RADIUS = 266;
  const PLAY_STEP_MS = 150;
  const LOCATION_PRESETS = [
    { name: 'Alaska', lat: 68.4, lon: -149.1, labelDx: 14, labelDy: -12 },
    { name: 'Canada', lat: 69.1, lon: -105.0, labelDx: -28, labelDy: -12 },
    { name: 'Greenland', lat: 72.0, lon: -40.0, labelDx: 4, labelDy: -16 },
    { name: 'Siberia', lat: 70.0, lon: 100.0, labelDx: 16, labelDy: -8 },
    { name: 'Central Arctic', lat: 85.0, lon: 0.0 },
  ];

  let grid = null;
  let coast = null;
  let projected = null;
  let proj = null;
  let colorFor = () => '#7a8f9a';
  let rafPending = false;
  let tip = null;
  let playTimer = null;
  let autoStepping = false;
  let resolveReady = null;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });

  function mapLatMin() {
    return grid?.meta?.map_lat_min ?? 60;
  }

  function arcticLatMin() {
    return grid?.meta?.arctic_lat_min ?? 66.5;
  }

  function fmtLat(lat) {
    return `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}`;
  }
  function fmtLon(lon) {
    const a = Math.abs(lon);
    if (lon < 0) return `${a.toFixed(1)}° W`;
    if (lon > 0) return `${a.toFixed(1)}° E`;
    return `${a.toFixed(1)}°`;
  }
  function fmtAnom(v) {
    if (v == null || Number.isNaN(v)) return '—';
    const sign = v > 0 ? '+' : '';
    return `${sign}${Number(v).toFixed(1)}°C`;
  }

  function makeColorFn(domain) {
    const [lo, mid, hi] = domain;
    // Piecewise diverging: blue ← off-white → deep red, fixed domain
    const scale = d3
      .scaleLinear()
      .domain([lo, mid, hi])
      .range(['#2166ac', '#f7f4ef', '#b2182b'])
      .interpolate(d3.interpolateRgb)
      .clamp(true);
    return (v) => {
      if (v == null || Number.isNaN(Number(v))) return '#6e8490';
      return scale(Number(v));
    };
  }

  function makeProjection() {
    const capRadius = 90 - mapLatMin();
    const p = d3.geoAzimuthalEquidistant().rotate([0, -90]).precision(0.25);
    // Polar cap from the North Pole out to mapLatMin()
    const cap = d3.geoCircle().center([0, 90]).radius(capRadius).precision(0.5)();
    p.fitExtent(
      [
        [CX - RADIUS, CY - RADIUS],
        [CX + RADIUS, CY + RADIUS],
      ],
      cap
    );
    p.clipAngle(capRadius + 0.5);
    p.clipExtent([
      [CX - RADIUS - 1, CY - RADIUS - 1],
      [CX + RADIUS + 1, CY + RADIUS + 1],
    ]);
    return p;
  }

  /** Project a lon/lat quad to screen-space rings without clipping across ±180°. */
  function projectQuad(cell) {
    const { lat0, lat1, lon0, lon1 } = cell;
    if (lon1 <= lon0) return [];

    const densify = (a, b, n) => {
      const out = [];
      for (let s = 0; s <= n; s++) {
        const t = s / n;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      return out;
    };

    const buildRing = (lo0, lo1) => {
      const geo = [];
      densify([lo0, lat0], [lo1, lat0], 3).forEach((p) => geo.push(p));
      densify([lo1, lat0], [lo1, lat1], 3)
        .slice(1)
        .forEach((p) => geo.push(p));
      densify([lo1, lat1], [lo0, lat1], 3)
        .slice(1)
        .forEach((p) => geo.push(p));
      densify([lo0, lat1], [lo0, lat0], 3)
        .slice(1, -1)
        .forEach((p) => geo.push(p));

      const screen = [];
      for (const [lo, la] of geo) {
        const xy = proj([lo, la]);
        if (!xy || Number.isNaN(xy[0]) || Number.isNaN(xy[1])) return null;
        screen.push(xy);
      }
      if (screen.length < 3) return null;
      return screen;
    };

    const ring = buildRing(lon0, lon1);
    return ring ? [ring] : [];
  }

  function precomputeGeometry() {
    const path = d3.geoPath(proj);
    projected = grid.cells.map((cell, cellIndex) => {
      const rings = projectQuad(cell);
      let path2d = null;
      if (rings.length && typeof Path2D !== 'undefined') {
        path2d = new Path2D();
        for (const ring of rings) {
          path2d.moveTo(ring[0][0], ring[0][1]);
          for (let i = 1; i < ring.length; i++) path2d.lineTo(ring[i][0], ring[i][1]);
          path2d.closePath();
        }
      }
      // SVG outline path for highlight (first ring only is enough)
      let d = null;
      if (rings[0]) {
        d =
          'M' +
          rings[0].map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('L') +
          'Z';
      }
      const centroid = proj([cell.lon, Math.min(cell.lat, 89.5)]) || [CX, CY];
      return { d, path2d, rings, centroid, cell, cellIndex, path };
    });
  }

  function drawLegend() {
    const c = document.getElementById('legendCanvas');
    if (!c || !grid) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const [lo, mid, hi] = grid.meta.colorDomain;
    const span = hi - lo || 1;
    for (let x = 0; x < w; x++) {
      const v = lo + (span * x) / Math.max(1, w - 1);
      ctx.fillStyle = colorFor(v);
      ctx.fillRect(x, 0, 1, h);
    }
    const ticks = document.getElementById('legendTicks');
    if (ticks) {
      const interior = d3
        .ticks(lo, hi, 5)
        .filter((v) => (v - lo) / span > 0.12 && (hi - v) / span > 0.12);
      if ((mid - lo) / span > 0.08 && (hi - mid) / span > 0.08 && !interior.includes(mid)) {
        interior.push(mid);
      }
      const values = [lo, ...interior, hi].sort((a, b) => a - b);
      ticks.innerHTML = values
        .map((v, idx) => {
          const pct = ((v - lo) / span) * 100;
          const label = `${v > 0 ? '+' : ''}${v}°`;
          const edgeClass = idx === 0 ? ' tick-start' : idx === values.length - 1 ? ' tick-end' : '';
          return `<span class="legendTick${edgeClass}" style="left:${pct.toFixed(2)}%">${label}</span>`;
        })
        .join('');
    }
    document.getElementById('mapLegend')?.removeAttribute('aria-hidden');
  }

  function yearIndex(year) {
    return year - grid.years[0];
  }

  function cellValue(exp, year, cellIndex) {
    const row = grid.values[exp][yearIndex(year)];
    return row ? row[cellIndex] : null;
  }

  function arcticMean(exp, year) {
    if (grid.arcticMean && grid.arcticMean[exp]) {
      return grid.arcticMean[exp][yearIndex(year)];
    }
    return null;
  }

  function paintTemperature() {
    const c = document.getElementById('polarCanvas');
    if (!c || !projected || !grid) return;
    const displayScale = Math.max(1, (c.clientWidth || SIZE) / SIZE);
    const dpr = (window.devicePixelRatio || 1) * displayScale;
    const targetPx = Math.round(SIZE * dpr);
    if (c.width !== targetPx) {
      c.width = targetPx;
      c.height = targetPx;
      c.style.width = '100%';
      c.style.height = 'auto';
      c.style.aspectRatio = '1 / 1';
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0c2436';
    ctx.fillRect(0, 0, SIZE, SIZE);

    const st = ArcticState.getState();
    const row = grid.values[st.scenario.experiment][yearIndex(st.selectedYear)];
    for (let i = 0; i < projected.length; i++) {
      const p = projected[i];
      if (!p.path2d) continue;
      const fill = colorFor(row[i]);
      ctx.fillStyle = fill;
      ctx.fill(p.path2d);
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.75;
      ctx.stroke(p.path2d);
    }
    ctx.restore();
  }

  function schedulePaint() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      paintTemperature();
      updateHighlight();
    });
  }

  function drawCoastAndGraticule() {
    const path = d3.geoPath(proj);
    const mapLat = mapLatMin();
    const arcticLat = arcticLatMin();

    const rim = document.getElementById('polarRim');
    if (rim) {
      rim.setAttribute('cx', CX);
      rim.setAttribute('cy', CY);
      rim.setAttribute('r', RADIUS);
    }

    const grat = d3
      .geoGraticule()
      .extent([
        [-180, mapLat],
        [180, 90],
      ])
      .step([30, 10]);

    d3.select('#polarGraticule')
      .selectAll('path')
      .data([grat()])
      .join('path')
      .attr('d', path)
      .attr('fill', 'none')
      .attr('stroke', '#ffffff')
      .attr('stroke-opacity', 0.16)
      .attr('stroke-width', 0.8)
      .attr('pointer-events', 'none');

    const features = (coast.features || []).filter((f) => {
      let keep = false;
      const walk = (c) => {
        if (typeof c[0] === 'number') {
          if (c[1] >= mapLat - 5) keep = true;
        } else c.forEach(walk);
      };
      walk(f.geometry.coordinates);
      return keep;
    });

    d3.select('#polarCoast')
      .selectAll('path')
      .data(features)
      .join('path')
      .attr('d', path)
      .attr('fill', 'none')
      .attr('stroke', '#071824')
      .attr('stroke-opacity', 0.6)
      .attr('stroke-width', 1.15)
      .attr('pointer-events', 'none');

    const arcticCircleGeo = d3
      .geoCircle()
      .center([0, 90])
      .radius(90 - arcticLat)
      .precision(0.5)();
    const acGroup = d3.select('#polarArcticCircle');
    acGroup.selectAll('*').remove();
    acGroup
      .append('path')
      .datum(arcticCircleGeo)
      .attr('d', path)
      .attr('fill', 'none')
      .attr('stroke', '#071824')
      .attr('stroke-opacity', 0.5)
      .attr('stroke-width', 3.4)
      .attr('stroke-linecap', 'round')
      .attr('stroke-dasharray', '1.5 5.5')
      .attr('pointer-events', 'none');
    acGroup
      .append('path')
      .datum(arcticCircleGeo)
      .attr('d', path)
      .attr('fill', 'none')
      .attr('stroke', '#ffe0ab')
      .attr('stroke-opacity', 0.96)
      .attr('stroke-width', 2)
      .attr('stroke-linecap', 'round')
      .attr('stroke-dasharray', '1.5 5.5')
      .attr('pointer-events', 'none');

    const caption = document.getElementById('polarCaption');
    if (caption) {
      caption.textContent = `Dotted line: ${arcticLat}°N Arctic Circle (Arctic average) · Rim: ${mapLat}°N`;
    }
  }

  function lonMatches(c, lon, inclusive) {
    return [lon, lon - 360, lon + 360].some((cand) =>
      inclusive ? cand >= c.lon0 && cand <= c.lon1 : cand >= c.lon0 && cand < c.lon1
    );
  }

  function findCellAt(mx, my) {
    if (!proj || !projected) return null;
    if (Math.hypot(mx - CX, my - CY) > RADIUS) return null;
    const inv = proj.invert([mx, my]);
    if (!inv) return null;
    let [lon, lat] = inv;
    if (lat < mapLatMin()) return null;
    while (lon < -180) lon += 360;
    while (lon >= 180) lon -= 360;
    for (const p of projected) {
      const c = p.cell;
      if (lat >= c.lat0 && lat < c.lat1 && lonMatches(c, lon, false)) return p;
    }
    // Poleward-most cells: lat1 may be 90
    for (const p of projected) {
      const c = p.cell;
      if (lat >= c.lat0 && lat <= c.lat1 && lonMatches(c, lon, true)) return p;
    }
    return null;
  }

  function findCellForLocation(lat, lon) {
    if (!projected) return null;
    const direct = projected.find((p) => {
      const c = p.cell;
      return lat >= c.lat0 && lat <= c.lat1 && lonMatches(c, lon, true);
    });
    if (direct) return direct;
    const lonScale = Math.max(0.12, Math.cos((lat * Math.PI) / 180));
    return projected.reduce((best, p) => {
      const dLat = p.cell.lat - lat;
      let dLon = Math.abs(p.cell.lon - lon);
      dLon = Math.min(dLon, 360 - dLon) * lonScale;
      const distance = dLat * dLat + dLon * dLon;
      return !best || distance < best.distance ? { ...p, distance } : best;
    }, null);
  }

  function selectLocationPreset(preset) {
    const hit = findCellForLocation(preset.lat, preset.lon);
    if (!hit) return;
    ArcticState.setSelectedLocation({
      i: hit.cell.i,
      j: hit.cell.j,
      lat: preset.lat,
      lon: preset.lon,
      cellIndex: hit.cellIndex,
      name: preset.name,
    });
  }

  function drawLocationLabels() {
    if (!proj) return;
    const labels = LOCATION_PRESETS.filter((d) => d.name !== 'Central Arctic')
      .map((d) => ({ ...d, xy: proj([d.lon, d.lat]) }))
      .filter((d) => d.xy);
    d3.select('#polarLabels')
      .selectAll('text.locationMapLabel')
      .data(labels, (d) => d.name)
      .join('text')
      .attr('class', 'locationMapLabel')
      .attr('x', (d) => d.xy[0] + d.labelDx)
      .attr('y', (d) => d.xy[1] + d.labelDy)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'middle')
      .attr('fill', '#173d50')
      .attr('font-size', 13.5)
      .attr('font-weight', 850)
      .attr('letter-spacing', '.02em')
      .attr('pointer-events', 'none')
      .text((d) => d.name);
  }

  function updateHighlight() {
    if (!projected) return;
    const st = ArcticState.getState();
    const items = [];
    if (st.hoveredLocation) items.push({ loc: st.hoveredLocation, kind: 'hover' });
    if (st.selectedLocation) items.push({ loc: st.selectedLocation, kind: 'select' });

    d3.select('#polarHighlight')
      .selectAll('path')
      .data(items, (d) => d.kind + '-' + d.loc.cellIndex)
      .join('path')
      .attr('d', (d) => (projected[d.loc.cellIndex] ? projected[d.loc.cellIndex].d : null))
      .attr('fill', 'none')
      .attr('stroke', (d) => (d.kind === 'select' ? '#ffd88f' : '#ffffff'))
      .attr('stroke-width', (d) => (d.kind === 'select' ? 2.8 : 1.6))
      .attr('stroke-opacity', 0.95)
      .attr('pointer-events', 'none');
  }

  function positionTip(ev) {
    if (!tip) return;
    const pad = 14;
    const tw = tip.node().offsetWidth || 240;
    const th = tip.node().offsetHeight || 130;
    let x = ev.clientX + pad;
    let y = ev.clientY + pad;
    if (x + tw > window.innerWidth - 8) x = ev.clientX - tw - pad;
    if (y + th > window.innerHeight - 8) y = ev.clientY - th - pad;
    tip.style('left', `${Math.max(8, x)}px`).style('top', `${Math.max(8, y)}px`);
  }

  function showTip(ev, p) {
    const st = ArcticState.getState();
    const exp = st.scenario.experiment;
    tip
      .style('opacity', 1)
      .html(
        `<b>Arctic temperature anomaly</b><br>` +
        `Location: ${fmtLat(p.cell.lat)}, ${fmtLon(p.cell.lon)}<br>` +
        `Year: ${st.selectedYear}<br>` +
        `Scenario: ${st.scenario.label.split('·')[0].trim()}<br>` +
        `Local warming: ${fmtAnom(cellValue(exp, st.selectedYear, p.cellIndex))}<br>` +
        `Arctic average: ${fmtAnom(arcticMean(exp, st.selectedYear))}`
      );
    positionTip(ev);
  }

  function hideTip() {
    if (tip) tip.style('opacity', 0);
  }

  function eventToMapXY(ev) {
    const svg = document.getElementById('polarOverlay');
    const rect = svg.getBoundingClientRect();
    return {
      mx: ((ev.clientX - rect.left) / rect.width) * SIZE,
      my: ((ev.clientY - rect.top) / rect.height) * SIZE,
    };
  }

  function bindPointer() {
    const wrap = document.getElementById('polarWrap');
    if (!wrap) return;
    wrap.addEventListener('pointermove', (ev) => {
      const { mx, my } = eventToMapXY(ev);
      const hit = findCellAt(mx, my);
      if (!hit) {
        ArcticState.setHoveredLocation(null);
        hideTip();
        return;
      }
      ArcticState.setHoveredLocation({
        i: hit.cell.i,
        j: hit.cell.j,
        lat: hit.cell.lat,
        lon: hit.cell.lon,
        cellIndex: hit.cellIndex,
      });
      showTip(ev, hit);
    });
    wrap.addEventListener('pointerleave', () => {
      ArcticState.setHoveredLocation(null);
      hideTip();
    });
    wrap.addEventListener('click', (ev) => {
      const { mx, my } = eventToMapXY(ev);
      const hit = findCellAt(mx, my);
      if (!hit) return;
      ArcticState.setSelectedLocation({
        i: hit.cell.i,
        j: hit.cell.j,
        lat: hit.cell.lat,
        lon: hit.cell.lon,
        cellIndex: hit.cellIndex,
      });
    });
  }

  function setStatus(msg, isError) {
    const el = document.getElementById('polarStatus');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = msg;
    el.classList.toggle('error', !!isError);
  }

  function syncPlayButton() {
    const btn = document.getElementById('yearPlayBtn');
    if (!btn) return;
    const playing = !!playTimer;
    btn.textContent = playing ? '⏸ Pause' : '▶ Play';
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.setAttribute('aria-label', playing ? 'Pause year animation' : 'Play year animation');
    btn.classList.toggle('playing', playing);
  }

  function stopPlay() {
    if (!playTimer) return;
    clearInterval(playTimer);
    playTimer = null;
    syncPlayButton();
  }

  function startPlay() {
    if (playTimer) return;
    const initial = ArcticState.getState();
    if (initial.selectedYear >= initial.yearMax) {
      autoStepping = true;
      ArcticState.setYear(initial.yearMin);
      autoStepping = false;
    }
    playTimer = setInterval(() => {
      const cur = ArcticState.getState();
      if (cur.selectedYear >= cur.yearMax) {
        stopPlay();
        return;
      }
      autoStepping = true;
      ArcticState.setYear(cur.selectedYear + 1);
      autoStepping = false;
      if (ArcticState.getState().selectedYear >= cur.yearMax) {
        stopPlay();
      }
    }, PLAY_STEP_MS);
    syncPlayButton();
  }

  function togglePlay() {
    if (playTimer) stopPlay();
    else startPlay();
  }

  function updateChrome() {
    const st = ArcticState.getState();
    const yearLabel = document.getElementById('yearLabel');
    const yearRange = document.getElementById('yearRange');
    if (yearLabel) yearLabel.textContent = st.selectedYear;
    if (yearRange && +yearRange.value !== st.selectedYear) yearRange.value = st.selectedYear;

    document.querySelectorAll('#tmScenarios [data-scenario]').forEach((b) => {
      b.classList.toggle('active', b.dataset.scenario === st.selectedScenario);
    });
    const explain = document.getElementById('scenarioExplain');
    if (explain) explain.textContent = st.scenario.plain;

    const locLabel = document.getElementById('locationLabel');
    const clearBtn = document.getElementById('clearLocation');
    document.querySelectorAll('.locationPresets [data-location]').forEach((button) => {
      const active = button.dataset.location === st.selectedLocation?.name;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (st.selectedLocation) {
      if (locLabel) {
        const place = st.selectedLocation.name ? `${st.selectedLocation.name} · ` : '';
        locLabel.textContent = `${place}Pinned: ${fmtLat(st.selectedLocation.lat)}, ${fmtLon(st.selectedLocation.lon)}`;
      }
      if (clearBtn) clearBtn.hidden = false;
    } else {
      if (locLabel) locLabel.textContent = `Showing Arctic-wide average (≥${arcticLatMin()}°N)`;
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  /** Resolve data URLs from this script's directory so GitHub project Pages paths work. */
  function assetUrl(relPath) {
    const script = document.querySelector('script[src*="polar-map.js"]');
    if (script && script.src) {
      return new URL('../' + relPath.replace(/^\//, ''), script.src).href;
    }
    const base = document.querySelector('base')?.href || document.baseURI;
    return new URL(relPath, base).href;
  }

  async function init() {
    tip = d3.select('body').append('div').attr('class', 'tip tipWide');
    setStatus('Loading Arctic temperature data…');

    try {
      const [gridRes, meanRes, coastRes] = await Promise.all([
        fetch(assetUrl('data/arctic_tas_grid.json')),
        fetch(assetUrl('data/arctic_mean_timeseries.json')),
        fetch(assetUrl('data/ne_110m_coastline.geojson')),
      ]);
      if (!gridRes.ok) throw new Error(`Grid data HTTP ${gridRes.status} (${gridRes.url})`);
      if (!meanRes.ok) throw new Error(`Mean series HTTP ${meanRes.status} (${meanRes.url})`);
      if (!coastRes.ok) throw new Error(`Coastline HTTP ${coastRes.status} (${coastRes.url})`);
      setStatus('Building polar map…');
      // Let the status text paint before heavy CPU work
      await new Promise((r) => requestAnimationFrame(() => r()));
      const [gridData, means, coastData] = await Promise.all([
        gridRes.json(),
        meanRes.json(),
        coastRes.json(),
      ]);
      gridData.arcticMean = means.arcticMean;
      grid = gridData;
      coast = coastData;
      if (resolveReady) resolveReady(grid);

      colorFor = makeColorFn(grid.meta.colorDomain);
      proj = makeProjection();
      precomputeGeometry();
      drawCoastAndGraticule();
      drawLocationLabels();
      drawLegend();
      bindPointer();
      setStatus(null);
      schedulePaint();
      updateChrome();

      ArcticState.subscribe((_st, changed) => {
        if (changed.year && !autoStepping && playTimer) stopPlay();
        updateChrome();
        if (changed.year || changed.scenario) schedulePaint();
        if (changed.hover || changed.location) updateHighlight();
      });

      const yearRange = document.getElementById('yearRange');
      if (yearRange) {
        yearRange.addEventListener('input', (e) => {
          stopPlay();
          ArcticState.setYear(e.target.value);
        });
      }
      document.getElementById('yearPlayBtn')?.addEventListener('click', togglePlay);
      syncPlayButton();
      document.querySelectorAll('#tmScenarios [data-scenario]').forEach((btn) => {
        btn.addEventListener('click', () => ArcticState.setScenario(btn.dataset.scenario));
      });
      document.querySelectorAll('.locationPresets [data-location]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = LOCATION_PRESETS.find((d) => d.name === btn.dataset.location);
          if (preset) selectLocationPreset(preset);
        });
      });
      document.getElementById('clearLocation')?.addEventListener('click', () => {
        ArcticState.clearSelectedLocation();
      });
    } catch (err) {
      console.error(err);
      if (resolveReady) resolveReady(null);
      setStatus(
        'Could not load Arctic climate data. Hard-refresh the page, or check the browser console for details.',
        true
      );
    }
  }

  global.PolarMap = {
    init,
    whenReady: () => readyPromise,
    getGrid: () => grid,
    cellValue,
    arcticMean,
    fmtAnom,
    fmtLat,
    fmtLon,
  };
})(window);
