/**
 * Scroll reveal, synchronized three-futures cards, and observed sea-ice chapter.
 * Keeps all projected-temperature interactions on ArcticState and keeps the
 * independent NSIDC observation record separate.
 */
(function (global) {
  const EXPERIMENTS = { low: 'ssp126', mid: 'ssp245', high: 'ssp585' };
  const CARD_IDS = { low: 'Low', mid: 'Mid', high: 'High' };
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function assetUrl(relPath) {
    const script = document.querySelector('script[src*="story-enhancements.js"]');
    if (script && script.src) return new URL('../' + relPath.replace(/^\//, ''), script.src).href;
    return new URL(relPath, document.baseURI).href;
  }

  function formatTemp(value) {
    if (value == null || !Number.isFinite(value)) return '—';
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}°C`;
  }

  async function loadArcticMeans() {
    if (global.PolarMap?.whenReady) {
      const grid = await global.PolarMap.whenReady();
      if (grid?.arcticMean && grid?.years) return grid;
    }
    const response = await fetch(assetUrl('data/arctic_mean_timeseries.json'));
    if (!response.ok) throw new Error('Arctic time series unavailable');
    return response.json();
  }

  function renderThreeFutures(data) {
    const state = ArcticState.getState();
    const yearIndex = data.years.indexOf(state.selectedYear);
    Object.entries(EXPERIMENTS).forEach(([key, experiment]) => {
      const suffix = CARD_IDS[key];
      const value = data.arcticMean?.[experiment]?.[yearIndex];
      const valueEl = document.getElementById(`future${suffix}Value`);
      const yearEl = document.getElementById(`future${suffix}Year`);
      const card = document.querySelector(`.futureCard[data-scenario="${key}"]`);
      if (valueEl) valueEl.textContent = formatTemp(value);
      if (yearEl) yearEl.textContent = `${state.selectedYear} · projected`;
      if (card) card.setAttribute('aria-pressed', String(key === state.selectedScenario));
    });
  }

  function updateRevealMeans(data) {
    const i0 = data.years.indexOf(2081);
    const i1 = data.years.indexOf(2100);
    if (i0 < 0 || i1 < i0) return;
    ['low', 'high'].forEach((key) => {
      const values = data.arcticMean?.[EXPERIMENTS[key]]?.slice(i0, i1 + 1).filter(Number.isFinite) || [];
      if (!values.length) return;
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      const el = document.getElementById(key === 'low' ? 'revealLowTemp' : 'revealHighTemp');
      if (el) el.textContent = formatTemp(mean);
    });
  }

  function initFutureReveal() {
    const stage = document.getElementById('futureReveal');
    const sticky = document.getElementById('futureSticky');
    const high = document.getElementById('futureSceneHigh');
    const edge = document.getElementById('futureRevealEdge');
    const progressEl = document.getElementById('futureRevealProgress');
    const percentEl = document.getElementById('futureRevealPercent');
    const barEl = document.getElementById('futureRevealBar');
    if (!stage || !sticky || !high || !edge || !progressEl || !percentEl || !barEl) return;

    let pending = false;
    const render = () => {
      pending = false;
      const rect = stage.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(sticky).top) || 0;
      const distance = Math.max(1, rect.height - sticky.offsetHeight);
      const progress = Math.max(0, Math.min(1, (stickyTop - rect.top) / distance));
      const percent = Math.round(progress * 100);
      const clipped = 100 - progress * 100;
      high.style.clipPath = `inset(0 0 ${clipped}% 0)`;
      edge.style.top = `${progress * 100}%`;
      edge.style.opacity = progress > 0.015 && progress < 0.985 ? '1' : '0';
      percentEl.textContent = `${percent}%`;
      barEl.style.width = `${percent}%`;
      progressEl.setAttribute('aria-valuenow', String(percent));
    };
    const requestRender = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(render);
    };
    addEventListener('scroll', requestRender, { passive: true });
    addEventListener('resize', requestRender, { passive: true });
    prefersReducedMotion.addEventListener?.('change', requestRender);
    render();
  }

  function drawSeaIce(data) {
    const observations = data.observations || [];
    const svg = d3.select('#seaIceChart');
    const range = document.getElementById('seaIceRange');
    if (svg.empty() || !range || !observations.length) return;

    const W = 680;
    const H = 310;
    const margin = { top: 22, right: 22, bottom: 42, left: 62 };
    const innerW = W - margin.left - margin.right;
    const innerH = H - margin.top - margin.bottom;
    const x = d3.scaleLinear().domain(d3.extent(observations, (d) => d.year)).range([0, innerW]);
    const y = d3.scaleLinear().domain([3, 8]).range([innerH, 0]);
    const referenceRows = observations.filter((d) => d.year >= 1981 && d.year <= 2010);
    const reference = d3.mean(referenceRows, (d) => d.extent);

    svg.selectAll('*').remove();
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    g.append('g')
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat((d) => `${d}`))
      .call((axis) => {
        axis.select('.domain').remove();
        axis.selectAll('line').attr('stroke', '#28495d').attr('stroke-dasharray', '3 7');
        axis.selectAll('text').attr('fill', '#9bbbc8').attr('font-size', 14).attr('font-weight', 700);
      });
    g.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(d3.axisBottom(x).tickValues([1979, 1990, 2000, 2010, 2020, 2026]).tickFormat(d3.format('d')))
      .call((axis) => {
        axis.select('.domain').attr('stroke', '#476c7e');
        axis.selectAll('line').attr('stroke', '#476c7e');
        axis.selectAll('text').attr('fill', '#9bbbc8').attr('font-size', 14).attr('font-weight', 700);
      });
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -innerH / 2)
      .attr('y', -45)
      .attr('text-anchor', 'middle')
      .attr('fill', '#9bc5d1')
      .attr('font-size', 13)
      .attr('font-weight', 800)
      .text('MILLION KM²');

    g.append('line')
      .attr('x1', 0).attr('x2', innerW)
      .attr('y1', y(reference)).attr('y2', y(reference))
      .attr('stroke', '#e8a66a').attr('stroke-width', 2).attr('stroke-dasharray', '7 6');
    g.append('text')
      .attr('x', innerW - 4).attr('y', y(reference) - 8).attr('text-anchor', 'end')
      .attr('fill', '#f0b47e').attr('font-size', 13).attr('font-weight', 800)
      .text(`1981–2010 mean · ${reference.toFixed(2)}`);

    const line = d3.line().x((d) => x(d.year)).y((d) => y(d.extent));
    g.append('path')
      .datum(observations)
      .attr('fill', 'none').attr('stroke', '#67bdd7').attr('stroke-width', 4)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('d', line);

    const cursor = g.append('g').attr('class', 'seaIceCursor');
    cursor.append('line').attr('y1', 0).attr('y2', innerH).attr('stroke', '#b6fbff').attr('stroke-dasharray', '5 6');
    cursor.append('circle').attr('r', 7).attr('fill', '#64d6df').attr('stroke', '#e8ffff').attr('stroke-width', 3);

    const first = observations[0];
    function selectYear(rawYear) {
      const year = Math.max(first.year, Math.min(observations[observations.length - 1].year, Math.round(+rawYear)));
      const row = observations.find((d) => d.year === year) || observations[0];
      range.value = row.year;
      document.getElementById('seaIceValue').textContent = `${row.extent.toFixed(2)} million km²`;
      document.getElementById('seaIceYearOutput').textContent = row.year;
      const change = ((row.extent - first.extent) / first.extent) * 100;
      document.getElementById('seaIceChange').textContent =
        row.year === first.year
          ? `${first.year} starts this satellite-era series.`
          : `${Math.abs(change).toFixed(0)}% ${change <= 0 ? 'less' : 'more'} September extent than ${first.year}; year-to-year weather still creates visible variation.`;
      cursor.select('line').attr('x1', x(row.year)).attr('x2', x(row.year));
      cursor.select('circle').attr('cx', x(row.year)).attr('cy', y(row.extent));
      const visualYear = document.getElementById('bearPanelYear');
      const visualExtent = document.getElementById('bearExtentValue');
      const visualChange = document.getElementById('bearChangeValue');
      const narrative = document.getElementById('bearNarrative');
      const areaCircle = document.getElementById('iceExtentCircle');
      if (visualYear) visualYear.textContent = row.year;
      if (visualExtent) visualExtent.textContent = row.extent.toFixed(2);
      if (visualChange) {
        const sign = change < 0 ? '−' : change > 0 ? '+' : '';
        visualChange.textContent = `${sign}${Math.abs(change).toFixed(1)}%`;
      }
      if (narrative) {
        narrative.textContent = row.year === first.year
          ? `${first.year} is the comparison baseline for this satellite-era September record.`
          : `The ${row.year} September average is ${Math.abs(change).toFixed(1)}% ${change < 0 ? 'below' : 'above'} the ${first.year} reading, even though individual years can rebound.`;
      }
      if (areaCircle) {
        const referenceRadius = 150;
        const radius = referenceRadius * Math.sqrt(row.extent / first.extent);
        areaCircle.setAttribute('r', radius.toFixed(1));
      }
      document.querySelectorAll('[data-sea-ice-year]').forEach((button) => {
        const active = Number(button.dataset.seaIceYear) === row.year;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }

    g.append('rect')
      .attr('width', innerW).attr('height', innerH).attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('click', (event) => {
        const [px] = d3.pointer(event);
        selectYear(x.invert(px));
      });
    range.addEventListener('input', (event) => selectYear(event.target.value));
    document.querySelectorAll('[data-sea-ice-year]').forEach((button) => {
      button.addEventListener('click', () => selectYear(button.dataset.seaIceYear));
    });
    selectYear(range.value);
  }

  async function initSeaIce() {
    const status = document.getElementById('seaIceValue');
    if (!status) return;
    try {
      const response = await fetch(assetUrl('data/nsidc_september_extent.json'));
      if (!response.ok) throw new Error('NSIDC observations unavailable');
      drawSeaIce(await response.json());
    } catch (error) {
      console.error('Sea-ice chapter failed to load', error);
      status.textContent = 'Data unavailable';
    }
  }

  async function init() {
    initFutureReveal();
    initSeaIce();
    document.querySelectorAll('.futureCard').forEach((card) => {
      card.addEventListener('click', () => ArcticState.setScenario(card.dataset.scenario));
    });
    try {
      const arcticData = await loadArcticMeans();
      renderThreeFutures(arcticData);
      updateRevealMeans(arcticData);
      ArcticState.subscribe((_state, changed) => {
        if (changed.year || changed.scenario) renderThreeFutures(arcticData);
      });
    } catch (error) {
      console.error('Future comparison failed to load', error);
    }
  }

  global.StoryEnhancements = { init };
})(window);
