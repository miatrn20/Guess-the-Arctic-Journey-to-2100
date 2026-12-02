/*
 * TODO: Replace remaining hardcoded summary numbers with values computed from data/:
 *  1. DATA (lines below): 2081–2100 Arctic (a) and global (g) anomaly averages for low/mid/high
 *     -> compute from data/arctic_mean_timeseries.json and data/global_anomalies.json (or summary.json).
 *  2. crossing (lines below): 10-year running-mean +3°C crossing years per region and scenario
 *     -> recompute from source regional CSV/JSON series.
 *  3. index.html Chapter 3 callout: hardcoded "3.9× → 2.5×" and "4.6°C to 8.6°C" copy
 *     -> compute dynamically from DATA.
 *  4. index.html Chapter 1/2 initial HTML fallback numbers (+8.0°C, +14.3°C, 2050, 2015–2100, 66.5°N, 60°N)
 *     -> hydrate initial defaults from loaded metadata/state.
 */
const DATA = {
  low: { label: 'SSP1-2.6 · Low emissions', a: 6.2, g: 1.6, color: '#208ed1' },
  mid: { label: 'SSP2-4.5 · Middle emissions', a: 9.2, g: 2.9, color: '#ee8a48' },
  high: { label: 'SSP5-8.5 · High emissions', a: 14.3, g: 5.7, color: '#ce4a6e' },
};

const DEFAULT_GUESS = 8;
let guess = DEFAULT_GUESS;
let shown = false;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function scenarioKey() {
  return ArcticState.getState().selectedScenario;
}

function chooseScenario(s) {
  ArcticState.setScenario(s);
}

function syncScenarioButtons() {
  const s = scenarioKey();
  $$('[data-scenario]').forEach((b) => b.classList.toggle('active', b.dataset.scenario === s));
}

$$('[data-scenario]').forEach((b) =>
  b.addEventListener('click', () => {
    chooseScenario(b.dataset.scenario);
    if (b.closest('#scenarios') && step >= 2) setStep(3);
    else setStep(step);
  })
);

function yGuess(n) {
  return 261 - n * 11.5;
}
const plotX0 = 53;
const plotX1 = 538;
let step = 1;

function setStep(n) {
  step = Math.max(step, n);
  $$('#howto li').forEach((li) => {
    const k = +li.dataset.step;
    li.classList.toggle('done', k < step || (k === 3 && shown));
    li.classList.toggle('active', k === step && !(k === 3 && shown));
  });
  $('#step1box').classList.toggle('focus', step === 1);
  $('#step2box').classList.toggle('focus', step === 2);
  $('#step2box').classList.toggle('locked', step < 2);
  const ok = step >= 3;
  $('#revealBtn').disabled = !ok;
  $('#revealBtn').classList.toggle('ready', ok && !shown);
  $('#revealHint').textContent = ok
    ? shown
      ? ''
      : 'Ready! Press Reveal'
    : step === 1
      ? 'Step 1: drag the purple dot first'
      : 'Step 2: pick a future';
}

function markUsed() {
  $('#guessPlot').classList.add('used');
  setStep(2);
}

function setGuess(raw) {
  const next = Math.max(0, Math.min(20, Math.round(Number(raw) * 2) / 2));
  const changed = next !== guess || shown;
  guess = next;
  if (changed) {
    shown = false;
    $('#result').classList.remove('show');
    $('#revealBtn').textContent = 'Reveal the future ↗';
  }
  markUsed();
  renderGuess();
  setStep(step);
}

function renderGuess() {
  const scenario = scenarioKey();
  const y = yGuess(guess);
  $('#guessValue').textContent = '+' + guess.toFixed(1) + '°C';
  $('#guessLarge').textContent = guess.toFixed(1) + '°';
  $('#guessRange').value = guess;
  $('#guessDot').setAttribute('cx', plotX1);
  $('#guessDot').setAttribute('cy', y);
  $('#guessHit').setAttribute('cx', plotX1);
  $('#guessHit').setAttribute('cy', y);
  $('#guessDotText').setAttribute('x', plotX1 - 18);
  $('#guessDotText').setAttribute('y', y - 18);
  $('#guessDotText').textContent = 'YOUR GUESS';
  $('#guessPulse').setAttribute('cx', plotX1);
  $('#guessPulse').setAttribute('cy', y);
  $('#dragHint').setAttribute('transform', `translate(0,${Math.max(0, y - 62)})`);
  $('#guessPath').setAttribute(
    'd',
    `M${plotX0} 261 C 175 258, 390 ${y + 45}, ${plotX1} ${y}`
  );
  if (shown) {
    const actual = DATA[scenario].a;
    $('#revealLine').style.display = '';
    $('#revealLine').setAttribute('y1', yGuess(actual));
    $('#revealLine').setAttribute('y2', yGuess(actual));
    $('#revealLine').setAttribute('stroke', DATA[scenario].color);
    $('#revealLabel').style.display = '';
    $('#revealLabel').setAttribute('y', yGuess(actual) - 8);
    $('#revealLabel').setAttribute('fill', DATA[scenario].color);
    $('#revealLabel').textContent = 'MODEL: +' + actual.toFixed(1) + '°C';
    $('#resultTemp').textContent = '+' + actual.toFixed(1) + '°C';
    $('#resultTemp').style.color = DATA[scenario].color;
    const delta = Math.abs(actual - guess);
    $('#resultText').textContent =
      delta < 0.05
        ? 'An exact end-of-century match!'
        : `Your guess is ${delta.toFixed(1)}°C ${guess < actual ? 'below' : 'above'} this scenario's projected end-of-century Arctic warming.`;
  } else {
    $('#revealLine').style.display = 'none';
    $('#revealLabel').style.display = 'none';
  }
  renderTakeaway();
}

const svgNS = 'http://www.w3.org/2000/svg';
function node(tag, attrs, text, parent) {
  const el = document.createElementNS(svgNS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
  if (text !== undefined && text !== null) el.textContent = text;
  if (parent) parent.appendChild(el);
  return el;
}

const gg = $('#guessGrid');
for (let t = 0; t <= 20; t += 5) {
  const y = yGuess(t);
  node('line', { x1: 53, x2: 538, y1: y, y2: y, class: 'gridline' }, null, gg);
  node('text', { x: 41, y: y + 4, 'text-anchor': 'end', class: 'axislabel' }, '+' + t + '°', gg);
}
node('line', { x1: 53, x2: 538, y1: 261, y2: 261, stroke: '#8cabb7' }, null, gg);

$('#guessRange').addEventListener('input', (e) => setGuess(e.target.value));
let dragging = false;
const guessPlot = $('#guessPlot');
const guessHit = $('#guessHit');
const guessDot = $('#guessDot');

function pointerToGuess(e) {
  const rect = guessPlot.getBoundingClientRect();
  const localY = (e.clientY - rect.top) * (305 / rect.height);
  setGuess((261 - localY) / 11.5);
}
function endDrag(e) {
  if (!dragging) return;
  dragging = false;
  guessPlot.classList.remove('dragging');
  if (e && guessHit.hasPointerCapture?.(e.pointerId)) guessHit.releasePointerCapture(e.pointerId);
}
guessHit.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  dragging = true;
  guessPlot.classList.add('dragging');
  guessHit.setPointerCapture(e.pointerId);
  pointerToGuess(e);
});
guessHit.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  e.preventDefault();
  pointerToGuess(e);
});
guessHit.addEventListener('pointerup', endDrag);
guessHit.addEventListener('pointercancel', endDrag);
guessDot.setAttribute('pointer-events', 'none');

$('#revealBtn').addEventListener('click', () => {
  if (step < 3) return;
  if (shown) {
    shown = false;
    $('#result').classList.remove('show');
    $('#revealBtn').textContent = 'Reveal the future ↗';
  } else {
    shown = true;
    $('#result').classList.add('show');
    $('#revealBtn').textContent = 'Try another guess ↻';
  }
  renderGuess();
  setStep(step);
  if (shown) $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

function renderComparison() {
  const root = $('#comparisonSvg');
  root.replaceChildren();
  const scale = (v) => 145 + v * 30;
  for (let v = 0; v <= 16; v += 4) {
    node('line', { x1: scale(v), x2: scale(v), y1: 33, y2: 243, stroke: '#e3edf1', 'stroke-dasharray': '3 5' }, null, root);
    node('text', { x: scale(v), y: 264, 'text-anchor': 'middle', class: 'axislabel' }, v + '°C', root);
  }
  Object.entries(DATA).forEach(([key, d], i) => {
    const y = 78 + i * 74;
    node('text', { x: 11, y: y - 2, fill: '#325a69', 'font-size': '15', 'font-weight': '800' }, ['LOW', 'MIDDLE', 'HIGH'][i], root);
    node('line', { x1: scale(d.g), x2: scale(d.a), y1: y, y2: y, stroke: d.color, 'stroke-width': '8', 'stroke-opacity': '.45', 'stroke-linecap': 'round' }, null, root);
    node('circle', { cx: scale(d.g), cy: y, r: 8, fill: '#e8eff1', stroke: '#7394a3', 'stroke-width': '2' }, null, root);
    node('circle', { cx: scale(d.a), cy: y, r: 10, fill: d.color, stroke: '#fff', 'stroke-width': '3' }, null, root);
    node('text', { x: scale(d.g), y: y - 18, 'text-anchor': 'middle', fill: '#516e7b', 'font-size': '15', 'font-weight': '800' }, d.g.toFixed(1) + '°', root);
    node('text', { x: scale(d.a), y: y - 18, 'text-anchor': 'middle', fill: d.color, 'font-size': '16', 'font-weight': '900' }, d.a.toFixed(1) + '°', root);
    node('text', { x: scale(d.a) + 18, y: y + 5, fill: d.color, 'font-size': '14', 'font-weight': '800' }, (d.a / d.g).toFixed(1) + '× faster', root);
  });
}
renderComparison();

const crossing = {
  low: [2030, null, null, null, null],
  mid: [2026, 2065, 2100, null, null],
  high: [2027, 2052, 2062, 2070, 2079],
};
const regions = ['Arctic', 'Northern midlatitudes', 'Global', 'Tropics', 'Southern midlatitudes'];

const raceTip = d3.select('body').append('div').attr('class', 'tip');
const raceSvg = d3.select('#raceSvg');
const raceX = d3.scaleLinear().domain([2020, 2100]).range([220, 704]);
const raceY = d3.scaleBand().domain(regions).range([25, 295]).paddingInner(0.2);
raceSvg
  .append('g')
  .attr('class', 'raceAxis')
  .attr('transform', 'translate(0,306)')
  .call(d3.axisBottom(raceX).ticks(5).tickFormat(d3.format('d')).tickSize(-286))
  .call((g) => {
    g.select('.domain').remove();
    g.selectAll('line').attr('stroke', '#d8e6eb').attr('stroke-dasharray', '3 5');
    g.selectAll('text').attr('fill', '#7797a3').attr('font-size', 15).attr('dy', '1.2em');
  });
const raceRows = raceSvg
  .append('g')
  .selectAll('g')
  .data(regions)
  .join('g')
  .attr('transform', (d) => `translate(0,${raceY(d) + raceY.bandwidth() / 2})`);
raceRows
  .append('text')
  .attr('x', 10)
  .attr('y', 5)
  .attr('fill', '#244d60')
  .attr('font-size', (r, i) => (i === 1 ? 14 : 16))
  .attr('font-weight', 800)
  .text((d) => d);
raceRows.append('line').attr('x1', 220).attr('x2', 704).attr('stroke', '#eaf0f2');

function renderRace() {
  const scenario = scenarioKey();
  const color = DATA[scenario].color;
  const rows = regions.map((r, i) => ({ region: r, year: crossing[scenario][i] }));
  const g = raceSvg
    .selectAll('g.raceDot')
    .data(rows, (d) => d.region)
    .join((enter) => {
      const e = enter.append('g').attr('class', 'raceDot dot');
      e.append('circle').attr('r', 10).attr('stroke', '#fff').attr('stroke-width', 3);
      e.append('text').attr('class', 'lbl').attr('font-size', 17).attr('font-weight', 900).attr('dx', 14).attr('dy', -12);
      e.append('text')
        .attr('class', 'miss')
        .attr('x', 710)
        .attr('dy', 6)
        .attr('fill', '#647d8b')
        .attr('font-size', 18)
        .attr('font-weight', 800)
        .text('×');
      return e;
    });
  g.on('mousemove', (ev, d) => {
    raceTip
      .style('opacity', 1)
      .style('left', ev.clientX + 14 + 'px')
      .style('top', ev.clientY - 10 + 'px')
      .html(
        d.year
          ? `<b>${d.region}</b><br>First passes +3°C in <b>${d.year}</b><br>${DATA[scenario].label}`
          : `<b>${d.region}</b><br>Does not reach +3°C by 2100`
      );
  }).on('mouseleave', () => raceTip.style('opacity', 0));
  g.attr('transform', (d) => `translate(0,${raceY(d.region) + raceY.bandwidth() / 2})`);
  g.select('circle')
    .transition()
    .duration(700)
    .ease(d3.easeCubicOut)
    .attr('cx', (d) => (d.year ? raceX(d.year) : raceX(2100)))
    .attr('fill', color)
    .attr('opacity', (d) => (d.year ? 1 : 0));
  g.select('.lbl')
    .transition()
    .duration(700)
    .ease(d3.easeCubicOut)
    .attr('x', (d) => (d.year ? raceX(d.year) : raceX(2100)))
    .attr('fill', color)
    .attr('opacity', (d) => (d.year ? 1 : 0))
    .text((d) => d.year || '');
  g.select('.miss')
    .transition()
    .duration(400)
    .attr('opacity', (d) => (d.year ? 0 : 1));
  d3.select('#raceSubtitle').text(DATA[scenario].label);
}

function renderTakeaway() {
  const scenario = scenarioKey();
  const d = DATA[scenario];
  const sc = ArcticState.SCENARIOS[scenario];
  if (!d || !sc) return;

  const [scCode, scName] = sc.label.split(' · ');
  const scenarioDesc = scName ? `${scCode}, ${scName.toLowerCase()}` : sc.label;

  const modelValue = $('#takeawayModelValue');
  const guessDetail = $('#takeawayGuessDetail');
  const multValue = $('#takeawayMultValue');
  const multDetail = $('#takeawayMultDetail');
  const crossValue = $('#takeawayCrossValue');
  const crossDetail = $('#takeawayCrossDetail');

  if (modelValue) {
    modelValue.textContent = `+${d.a.toFixed(1)}°C`;
  }
  if (guessDetail) {
    const delta = Math.abs(d.a - guess);
    guessDetail.textContent =
      delta < 0.05
        ? `You guessed +${guess.toFixed(1)}°C, matching the model's Arctic warming under ${scenarioDesc}.`
        : `You guessed +${guess.toFixed(1)}°C, ${delta.toFixed(1)}°C ${guess < d.a ? 'below' : 'above'} the model's Arctic warming under ${scenarioDesc}.`;
  }

  const ratio = (d.a / d.g).toFixed(1);
  const gap = (d.a - d.g).toFixed(1);
  if (multValue) multValue.textContent = `${ratio}× faster`;
  if (multDetail) {
    multDetail.textContent = `+${d.a.toFixed(1)}°C in the Arctic vs. +${d.g.toFixed(1)}°C globally, a gap of ${gap}°C by 2081–2100.`;
  }

  const arcticIdx = regions.indexOf('Arctic');
  const globalIdx = regions.indexOf('Global');
  const arcticYear = arcticIdx >= 0 ? crossing[scenario][arcticIdx] : null;
  const globalYear = globalIdx >= 0 ? crossing[scenario][globalIdx] : null;
  if (crossValue) {
    crossValue.textContent = arcticYear ? String(arcticYear) : 'Not by 2100';
  }
  if (crossDetail) {
    const arcticClause = arcticYear
      ? `Under ${scenarioDesc}, the Arctic reaches +3°C in ${arcticYear}`
      : `Under ${scenarioDesc}, the Arctic stays below +3°C through 2100`;
    const globalClause = globalYear
      ? `while the global average crosses in ${globalYear}.`
      : 'while the global average stays below +3°C through 2100.';
    crossDetail.textContent = `${arcticClause}, ${globalClause}`;
  }
}

ArcticState.subscribe((_st, changed) => {
  if (changed.scenario) {
    shown = false;
    $('#result').classList.remove('show');
    $('#revealBtn').textContent = 'Reveal the future ↗';
    syncScenarioButtons();
    renderGuess();
    renderRace();
    renderTakeaway();
  }
});

const sections = $$('section[data-chapter]');
const progress = $('#progress');
function onScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  progress.style.width = (scrollY / max) * 100 + '%';
  let current = sections[0];
  sections.forEach((s) => {
    if (s.getBoundingClientRect().top < innerHeight * 0.5) current = s;
  });
  $('#navChapter').textContent = current.dataset.chapter;
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

syncScenarioButtons();
renderGuess();
renderRace();
renderTakeaway();
onScroll();
setStep(1);

const restartBtn = $('#restartBtn');
if (restartBtn) {
  restartBtn.addEventListener('click', (e) => {
    e.preventDefault();
    guess = DEFAULT_GUESS;
    shown = false;
    step = 1;
    $('#guessPlot')?.classList.remove('used');
    $('#result')?.classList.remove('show');
    const revealBtn = $('#revealBtn');
    if (revealBtn) revealBtn.textContent = 'Reveal the future ↗';
    renderGuess();
    renderRace();
    renderTakeaway();
    setStep(1);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
}

// Chapter 02 visualizations
PolarMap.init();
TimeChart.init();

// Scroll-over sticky offset helper (keeps tall pinned sections fully scrollable)
(function initStickyOffsets() {
  const pinned = ['#start', '#race'].map((s) => $(s)).filter(Boolean);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function syncStickyTop() {
    const reduce = reducedMotion.matches;
    pinned.forEach((el) => {
      if (reduce) {
        el.style.removeProperty('--sticky-top');
      } else {
        const top = Math.min(0, window.innerHeight - el.offsetHeight);
        el.style.setProperty('--sticky-top', `${top}px`);
      }
    });
  }

  syncStickyTop();
  addEventListener('resize', syncStickyTop, { passive: true });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(syncStickyTop);
    pinned.forEach((el) => ro.observe(el));
  }
  reducedMotion.addEventListener?.('change', syncStickyTop);

  const brandLink = $('a[href="#start"]');
  if (brandLink) {
    brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({
        top: 0,
        behavior: reducedMotion.matches ? 'auto' : 'smooth',
      });
    });
  }
})();
