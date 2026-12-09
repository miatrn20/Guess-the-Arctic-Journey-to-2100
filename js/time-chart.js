/**
 * Chapter 02 — Linked temperature anomaly line chart.
 */
(function (global) {
  let means = null;
  let grid = null;
  let tip = null;
  let ready = false;

  const margin = { top: 22, right: 66, bottom: 34, left: 48 };
  const W = 580;
  const H = 230;
  const innerW = W - margin.left - margin.right;
  const innerH = H - margin.top - margin.bottom;

  function seriesForLocation(cellIndex) {
    const out = {};
    ['ssp126', 'ssp245', 'ssp585'].forEach((exp) => {
      out[exp] = grid.years.map((year, yi) => {
        const v = grid.values[exp][yi][cellIndex];
        return { year, value: v };
      });
    });
    return out;
  }

  function arcticSeries() {
    const out = {};
    ['ssp126', 'ssp245', 'ssp585'].forEach((exp) => {
      out[exp] = means.years.map((year, yi) => ({
        year,
        value: means.arcticMean[exp][yi],
      }));
    });
    return out;
  }

  function yDomain(seriesMap) {
    let lo = 0;
    let hi = 5;
    Object.values(seriesMap).forEach((arr) => {
      arr.forEach((d) => {
        if (d.value == null) return;
        lo = Math.min(lo, d.value);
        hi = Math.max(hi, d.value);
      });
    });
    const pad = (hi - lo) * 0.08 || 1;
    return [Math.floor(lo - pad), Math.ceil(hi + pad)];
  }

  function render() {
    if (!ready) return;
    const svg = d3.select('#tmChart');
    if (svg.empty()) return;
    const st = ArcticState.getState();

    const meta = (grid && grid.meta) || {};
    const arcticLat = meta.arctic_lat_min ?? 66.5;
    const baseline = (meta.baseline || '1995-2014').replace('-', '–');

    let seriesMap;
    let title;
    let sub;
    if (st.selectedLocation) {
      seriesMap = seriesForLocation(st.selectedLocation.cellIndex);
      const place = st.selectedLocation.name ? `${st.selectedLocation.name} warming` : 'Local warming';
      title = `${place} · ${PolarMap.fmtLat(st.selectedLocation.lat)}, ${PolarMap.fmtLon(st.selectedLocation.lon)}`;
      sub = `Grid-cell anomaly · °C above ${baseline} (all scenarios)`;
    } else {
      seriesMap = arcticSeries();
      title = 'Arctic average warming';
      sub = `Latitude-weighted mean north of ${arcticLat}°N · °C above ${baseline}`;
    }
    const titleEl = document.getElementById('tmChartTitle');
    const subEl = document.getElementById('tmChartSub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;

    const [yearMin, yearMax] = d3.extent(means.years);
    const x = d3.scaleLinear().domain([yearMin, yearMax]).range([0, innerW]);
    const y = d3.scaleLinear().domain(yDomain(seriesMap)).nice().range([innerH, 0]);
    const xTicks = [
      yearMin,
      ...d3.ticks(yearMin, yearMax, 4).filter((yr) => yr > yearMin + 6 && yr < yearMax - 6),
      yearMax,
    ];

    svg.selectAll('*').remove();
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Grid
    g.append('g')
      .attr('class', 'tm-grid')
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-innerW)
          .tickFormat(() => '')
      )
      .call((sel) => {
        sel.select('.domain').remove();
        sel.selectAll('line').attr('stroke', '#d7e6ec').attr('stroke-dasharray', '3 5');
      });

    g.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(d3.axisBottom(x).tickValues(xTicks).tickFormat(d3.format('d')))
      .call((sel) => {
        sel.select('.domain').attr('stroke', '#9bb4bf');
        sel.selectAll('text').attr('fill', '#516f7c').attr('font-size', 14).attr('font-weight', 700);
        sel.selectAll('line').attr('stroke', '#9bb4bf');
      });

    g.append('g')
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickFormat((d) => (d > 0 ? `+${d}` : `${d}`) + '°')
      )
      .call((sel) => {
        sel.select('.domain').remove();
        sel.selectAll('text').attr('fill', '#516f7c').attr('font-size', 14).attr('font-weight', 700);
        sel.selectAll('line').attr('stroke', 'none');
      });

    const line = d3
      .line()
      .defined((d) => d.value != null)
      .x((d) => x(d.year))
      .y((d) => y(d.value));

    const order = ['low', 'mid', 'high'];
    const endLabels = [];
    order.forEach((key) => {
      const sc = ArcticState.SCENARIOS[key];
      const exp = sc.experiment;
      const active = key === st.selectedScenario;
      const series = seriesMap[exp];
      g.append('path')
        .datum(series)
        .attr('fill', 'none')
        .attr('stroke', sc.color)
        .attr('stroke-width', active ? 3.4 : 2)
        .attr('stroke-opacity', active ? 1 : 0.38)
        .attr('d', line);

      const lastPt = [...series].reverse().find((d) => d.value != null);
      if (lastPt) {
        endLabels.push({
          key,
          label: sc.short,
          color: sc.color,
          active,
          y: y(lastPt.value),
        });
      }
    });

    // Direct right-end line labels with simple collision spacing
    endLabels.sort((a, b) => a.y - b.y);
    const minGap = 16;
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < minGap) {
        endLabels[i].y = endLabels[i - 1].y + minGap;
      }
    }
    if (endLabels.length && endLabels[endLabels.length - 1].y > innerH - 6) {
      endLabels[endLabels.length - 1].y = innerH - 6;
      for (let i = endLabels.length - 2; i >= 0; i--) {
        if (endLabels[i + 1].y - endLabels[i].y < minGap) {
          endLabels[i].y = endLabels[i + 1].y - minGap;
        }
      }
    }
    endLabels.forEach((d) => {
      g.append('text')
        .attr('x', innerW + 10)
        .attr('y', Math.max(8, d.y))
        .attr('dominant-baseline', 'central')
        .attr('fill', d.color)
        .attr('font-size', 14)
        .attr('font-weight', d.active ? 900 : 800)
        .attr('opacity', d.active ? 1 : 0.72)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 3)
        .attr('stroke-linejoin', 'round')
        .style('paint-order', 'stroke fill')
        .text(d.label);
    });

    // Reference Arctic mean (dashed) when a location is selected
    if (st.selectedLocation) {
      const ref = arcticSeries()[st.scenario.experiment];
      g.append('path')
        .datum(ref)
        .attr('fill', 'none')
        .attr('stroke', '#5d7a88')
        .attr('stroke-width', 1.6)
        .attr('stroke-dasharray', '5 4')
        .attr('stroke-opacity', 0.85)
        .attr('d', line);
    }

    // Year cursor
    const year = st.selectedYear;
    g.append('line')
      .attr('x1', x(year))
      .attr('x2', x(year))
      .attr('y1', 0)
      .attr('y2', innerH)
      .attr('stroke', '#1f5467')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4 4');

    const activeExp = st.scenario.experiment;
    const pt = seriesMap[activeExp].find((d) => d.year === year);
    if (pt && pt.value != null) {
      const cx = x(year);
      const cy = y(pt.value);
      g.append('circle')
        .attr('cx', cx)
        .attr('cy', cy)
        .attr('r', 6)
        .attr('fill', st.scenario.color)
        .attr('stroke', '#fff')
        .attr('stroke-width', 2.5);

      const nearRight = cx > innerW - 82;
      const nearTop = cy < 26;
      const lx = nearRight ? cx - 10 : cx + 10;
      const ly = nearTop ? cy + 20 : cy - 12;

      const badge = g.append('g').attr('pointer-events', 'none');
      const bg = badge.append('rect').attr('rx', 6).attr('fill', '#ffffff').attr('fill-opacity', 0.94);
      const lbl = badge
        .append('text')
        .attr('x', lx)
        .attr('y', ly)
        .attr('text-anchor', nearRight ? 'end' : 'start')
        .attr('fill', st.scenario.color)
        .attr('font-size', 14.5)
        .attr('font-weight', 900)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 4.5)
        .attr('stroke-linejoin', 'round')
        .style('paint-order', 'stroke fill')
        .text(PolarMap.fmtAnom(pt.value));
      const bb = lbl.node().getBBox();
      bg.attr('x', bb.x - 5).attr('y', bb.y - 2).attr('width', bb.width + 10).attr('height', bb.height + 4);
    }

    // Interaction overlay
    const overlay = g
      .append('rect')
      .attr('width', innerW)
      .attr('height', innerH)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair');

    overlay
      .on('mousemove', (ev) => {
        const [px] = d3.pointer(ev);
        const yr = Math.max(yearMin, Math.min(yearMax, Math.round(x.invert(px))));
        const vals = order.map((key) => {
          const sc = ArcticState.SCENARIOS[key];
          const row = seriesMap[sc.experiment].find((d) => d.year === yr);
          return { label: sc.short, color: sc.color, value: row ? row.value : null };
        });
        tip
          .style('opacity', 1)
          .html(
            `<b>${yr}</b><br>` +
            vals
              .map((v) => `<span style="color:${v.color}">●</span> ${v.label}: ${PolarMap.fmtAnom(v.value)}`)
              .join('<br>')
          );
        const pad = 12;
        let left = ev.clientX + pad;
        let top = ev.clientY + pad;
        const tw = 180;
        if (left + tw > window.innerWidth) left = ev.clientX - tw - pad;
        tip.style('left', left + 'px').style('top', top + 'px');
      })
      .on('mouseleave', () => tip.style('opacity', 0))
      .on('click', (ev) => {
        const [px] = d3.pointer(ev);
        const yr = Math.max(yearMin, Math.min(yearMax, Math.round(x.invert(px))));
        ArcticState.setYear(yr);
      });

    // Legend key
    const key = document.getElementById('tmChartKey');
    if (key) {
      key.innerHTML =
        order
          .map((k) => {
            const sc = ArcticState.SCENARIOS[k];
            const active = k === st.selectedScenario;
            return `<span class="tmKeyItem${active ? ' active' : ''}"><i style="background:${sc.color}"></i>${sc.label.split('·')[0].trim()}</span>`;
          })
          .join('') +
        (st.selectedLocation
          ? `<span class="tmKeyItem"><i class="dash"></i>Arctic average (selected scenario)</span>`
          : '');
    }
  }

  function assetUrl(relPath) {
    const script = document.querySelector('script[src*="time-chart.js"]');
    if (script && script.src) {
      return new URL('../' + relPath.replace(/^\//, ''), script.src).href;
    }
    const base = document.querySelector('base')?.href || document.baseURI;
    return new URL(relPath, base).href;
  }

  async function init() {
    tip = d3.select('body').append('div').attr('class', 'tip tipWide');
    try {
      // Reuse grid + means loaded by PolarMap to avoid a second ~2MB download
      let loadedGrid = null;
      if (PolarMap.whenReady) {
        loadedGrid = await PolarMap.whenReady();
      } else if (PolarMap.getGrid && PolarMap.getGrid() && PolarMap.getGrid().arcticMean) {
        loadedGrid = PolarMap.getGrid();
      }
      if (loadedGrid && loadedGrid.arcticMean) {
        grid = loadedGrid;
        means = {
          years: grid.years,
          arcticMean: grid.arcticMean,
        };
      } else {
        const [meanRes, gridRes] = await Promise.all([
          fetch(assetUrl('data/arctic_mean_timeseries.json')),
          fetch(assetUrl('data/arctic_tas_grid.json')),
        ]);
        if (!meanRes.ok || !gridRes.ok) throw new Error('chart data missing');
        means = await meanRes.json();
        grid = await gridRes.json();
      }
      if (!means || !means.arcticMean) throw new Error('Arctic mean series missing');
      ready = true;
      render();
      ArcticState.subscribe((_st, changed) => {
        if (changed.year || changed.scenario || changed.location) render();
      });
    } catch (err) {
      console.error('Time chart failed to load', err);
      const titleEl = document.getElementById('tmChartTitle');
      if (titleEl) titleEl.textContent = 'Chart data unavailable';
    }
  }

  global.TimeChart = { init, render };
})(window);
