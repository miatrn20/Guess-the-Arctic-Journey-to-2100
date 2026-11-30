/**
 * Chapter 02 — Linked temperature anomaly line chart.
 */
(function (global) {
  let means = null;
  let grid = null;
  let tip = null;
  let ready = false;

  const margin = { top: 18, right: 22, bottom: 36, left: 48 };
  const W = 700;
  const H = 260;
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

    let seriesMap;
    let title;
    let sub;
    if (st.selectedLocation) {
      seriesMap = seriesForLocation(st.selectedLocation.cellIndex);
      title = `Local warming · ${PolarMap.fmtLat(st.selectedLocation.lat)}, ${PolarMap.fmtLon(st.selectedLocation.lon)}`;
      sub = 'Grid-cell anomaly · °C above 1995–2014 (all scenarios)';
    } else {
      seriesMap = arcticSeries();
      title = 'Arctic average warming';
      sub = 'Latitude-weighted mean north of 66.5°N · °C above 1995–2014';
    }
    const titleEl = document.getElementById('tmChartTitle');
    const subEl = document.getElementById('tmChartSub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;

    const x = d3.scaleLinear().domain([2015, 2100]).range([0, innerW]);
    const y = d3.scaleLinear().domain(yDomain(seriesMap)).nice().range([innerH, 0]);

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
      .call(
        d3
          .axisBottom(x)
          .tickValues([2015, 2030, 2050, 2070, 2100])
          .tickFormat(d3.format('d'))
      )
      .call((sel) => {
        sel.select('.domain').attr('stroke', '#9bb4bf');
        sel.selectAll('text').attr('fill', '#6a8793').attr('font-size', 13).attr('font-weight', 700);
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
        sel.selectAll('text').attr('fill', '#6a8793').attr('font-size', 13).attr('font-weight', 700);
        sel.selectAll('line').attr('stroke', 'none');
      });

    const line = d3
      .line()
      .defined((d) => d.value != null)
      .x((d) => x(d.year))
      .y((d) => y(d.value));

    const order = ['low', 'mid', 'high'];
    order.forEach((key) => {
      const sc = ArcticState.SCENARIOS[key];
      const exp = sc.experiment;
      const active = key === st.selectedScenario;
      g.append('path')
        .datum(seriesMap[exp])
        .attr('fill', 'none')
        .attr('stroke', sc.color)
        .attr('stroke-width', active ? 3.4 : 2)
        .attr('stroke-opacity', active ? 1 : 0.35)
        .attr('d', line);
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
      g.append('circle')
        .attr('cx', x(year))
        .attr('cy', y(pt.value))
        .attr('r', 6)
        .attr('fill', st.scenario.color)
        .attr('stroke', '#fff')
        .attr('stroke-width', 2.5);
      g.append('text')
        .attr('x', x(year) + 10)
        .attr('y', y(pt.value) - 10)
        .attr('fill', st.scenario.color)
        .attr('font-size', 14)
        .attr('font-weight', 900)
        .text(PolarMap.fmtAnom(pt.value));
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
        const yr = Math.max(2015, Math.min(2100, Math.round(x.invert(px))));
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
        const yr = Math.max(2015, Math.min(2100, Math.round(x.invert(px))));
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
      // Prefer grid already loaded by PolarMap to avoid a second ~2MB download
      let wait = 0;
      while ((!PolarMap.getGrid || !PolarMap.getGrid()) && wait < 100) {
        await new Promise((r) => setTimeout(r, 50));
        wait += 1;
      }
      if (PolarMap.getGrid && PolarMap.getGrid()) {
        grid = PolarMap.getGrid();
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
