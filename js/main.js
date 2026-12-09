const DATA = {
  low: { label: 'SSP1-2.6 · Low emissions', a: 6.2, g: 1.6, color: '#208ed1' },
  mid: { label: 'SSP2-4.5 · Middle emissions', a: 9.2, g: 2.9, color: '#ee8a48' },
  high: { label: 'SSP5-8.5 · High emissions', a: 14.3, g: 5.7, color: '#ce4a6e' },
};

const DEFAULT_GUESS = 8;
let guess = DEFAULT_GUESS;
let shown = false;
let hasGuessed = false;
let hasPickedScenario = true; // default High is already selected in UI/state
let journeyRecord = null;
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
  $$('[data-scenario]').forEach((b) => {
    const active = b.dataset.scenario === s;
    b.classList.toggle('active', active);
    if (b.matches('.futureCard, .comparisonRow')) b.setAttribute('aria-pressed', String(active));
  });
  const note = document.getElementById('ch1ScenarioExplain');
  const sc = ArcticState.SCENARIOS[s];
  if (note && sc) note.textContent = `${sc.plain} (${sc.label.split(' ·')[0]})`;
}

$$('[data-scenario]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.closest('#scenarios')) {
      hasPickedScenario = true;
    }
    chooseScenario(b.dataset.scenario);
    syncHowto();
  })
);

function yGuess(n) {
  return 261 - n * 11.5;
}
const plotX0 = 53;
const plotX1 = 538;

function syncHowto() {
  const readyToReveal = hasGuessed && hasPickedScenario;
  const activeStep = !hasGuessed ? 1 : !hasPickedScenario ? 2 : 3;

  $$('#howto li').forEach((li) => {
    const k = +li.dataset.step;
    const isDone =
      (k === 1 && hasGuessed) ||
      (k === 2 && hasPickedScenario) ||
      (k === 3 && shown);
    li.classList.toggle('done', isDone);
    li.classList.toggle('active', !isDone && k === activeStep);
  });

  $('#step1box')?.classList.toggle('focus', !hasGuessed);
  $('#step2box')?.classList.toggle('focus', hasGuessed && !hasPickedScenario);

  const revealBtn = $('#revealBtn');
  const revealHint = $('#revealHint');
  if (revealBtn) {
    revealBtn.disabled = !readyToReveal;
    revealBtn.classList.toggle('ready', readyToReveal && !shown);
  }
  if (revealHint) {
    revealHint.textContent = shown
      ? ''
      : readyToReveal
      ? 'Ready — click Reveal'
      : !hasGuessed
      ? 'Step 1: drag the dot or slider'
      : 'Step 2: confirm or change Low / Middle / High';
  }
}

function markUsed() {
  $('#guessPlot')?.classList.add('used');
  hasGuessed = true;
  if (!hasPickedScenario) {
    // Allow immediate reveal if user drags after inspecting, or highlight scenario choice cleanly
    syncHowto();
  }
}

function setGuess(raw) {
  const next = Math.max(0, Math.min(20, Math.round(Number(raw) * 2) / 2));
  const changed = next !== guess || shown;
  guess = next;
  if (changed) {
    shown = false;
    $('#result')?.classList.remove('show');
    const btn = $('#revealBtn');
    if (btn) btn.textContent = 'Reveal the future ↗';
  }
  markUsed();
  renderGuess();
  syncHowto();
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
        ? 'An exact match with CanESM5!'
        : `Your guess is ${delta.toFixed(1)}°C ${guess < actual ? 'below' : 'above'} CanESM5 (${DATA[scenario].label}).`;
  } else {
    $('#revealLine').style.display = 'none';
    $('#revealLabel').style.display = 'none';
  }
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
  if (!hasGuessed || !hasPickedScenario) return;
  if (shown) {
    shown = false;
    $('#result').classList.remove('show');
    $('#revealBtn').textContent = 'Reveal the future ↗';
  } else {
    shown = true;
    if (!journeyRecord) {
      journeyRecord = { guess, scenario: scenarioKey() };
    }
    $('#result').classList.add('show');
    $('#revealBtn').textContent = 'Hide reveal';
  }
  renderGuess();
  renderJourneyPass();
  syncHowto();
  if (shown) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('#result').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }
});

function renderComparison() {
  const selected = scenarioKey();
  const spotlightNotes = {
    low: 'Strong mitigation limits warming, but the Arctic still warms far more than the global mean.',
    mid: 'A middle-of-the-road pathway narrows emissions growth, yet Arctic warming still reaches about three times the global mean.',
    high: 'Continued high emissions push both the planet and the Arctic toward the largest warming in the comparison.',
  };

  $$('.comparisonRow').forEach((row) => {
    const key = row.dataset.scenario;
    const d = DATA[key];
    row.style.setProperty('--global-width', `${(d.g / 16) * 100}%`);
    row.style.setProperty('--arctic-width', `${(d.a / 16) * 100}%`);
    row.style.setProperty('--scenario-color', d.color);
    row.querySelector('.comparisonGlobalValue').textContent = `${d.g.toFixed(1)}°`;
    row.querySelector('.comparisonArcticValue').textContent = `${d.a.toFixed(1)}°`;
  });

  const d = DATA[selected];
  const scenario = ArcticState.SCENARIOS[selected];
  $('#comparisonSpotlightCode').textContent = scenario.label.split(' · ')[0];
  $('#comparisonSpotlightArctic').textContent = `+${d.a.toFixed(1)}°C`;
  $('#comparisonSpotlightGlobal').textContent = `+${d.g.toFixed(1)}°C`;
  $('#comparisonSpotlightRatio').textContent = `${(d.a / d.g).toFixed(1)}×`;
  $('#comparisonSpotlightNote').textContent = spotlightNotes[selected];
  $('#scenarioSpotlight').style.setProperty('--spotlight-color', d.color);

  const difference = DATA.high.a - DATA.low.a;
  $('#comparisonHighValue').textContent = `${DATA.high.a.toFixed(1)}°C`;
  $('#comparisonLowValue').textContent = `${DATA.low.a.toFixed(1)}°C`;
  $('#comparisonDifferenceValue').textContent = `${difference.toFixed(1)}°C`;
}

const crossing = {
  low: [2030, null, null, null, null],
  mid: [2026, 2065, 2100, null, null],
  high: [2027, 2052, 2062, 2070, 2079],
};
const regions = ['Arctic', 'Northern midlatitudes', 'Global', 'Tropics', 'Southern midlatitudes'];

const raceTip = d3.select('body').append('div').attr('class', 'tip');
const raceSvg = d3.select('#raceSvg');
const raceX = d3.scaleLinear().domain([2020, 2100]).range([205, 605]);
const raceY = d3.scaleBand().domain(regions).range([24, 268]).paddingInner(0.22);
raceSvg
  .append('g')
  .attr('class', 'raceAxis')
  .attr('transform', 'translate(0,276)')
  .call(d3.axisBottom(raceX).ticks(5).tickFormat(d3.format('d')).tickSize(-254))
  .call((g) => {
    g.select('.domain').remove();
    g.selectAll('line').attr('stroke', '#d8e6eb').attr('stroke-dasharray', '3 5');
    g.selectAll('text').attr('fill', '#668794').attr('font-size', 15).attr('font-weight', 700).attr('dy', '1.2em');
  });
const raceRows = raceSvg
  .append('g')
  .selectAll('g')
  .data(regions)
  .join('g')
  .attr('transform', (d) => `translate(0,${raceY(d) + raceY.bandwidth() / 2})`);
raceRows
  .append('text')
  .attr('x', 8)
  .attr('y', 5)
  .attr('fill', '#244d60')
  .attr('font-size', (r, i) => (i === 1 ? 14.5 : 16))
  .attr('font-weight', 800)
  .text((d) => d);
raceRows.append('line').attr('x1', 205).attr('x2', 605).attr('stroke', '#eaf0f2');

function renderRace() {
  const scenario = scenarioKey();
  const color = DATA[scenario].color;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rows = regions.map((r, i) => ({ region: r, year: crossing[scenario][i] }));
  const g = raceSvg
    .selectAll('g.raceDot')
    .data(rows, (d) => d.region)
    .join((enter) => {
      const e = enter.append('g').attr('class', 'raceDot dot');
      e.append('circle').attr('r', 10).attr('stroke', '#fff').attr('stroke-width', 3);
      e.append('text').attr('class', 'lbl').attr('font-size', 17).attr('font-weight', 900).attr('dx', 14).attr('dy', -11);
      e.append('text')
        .attr('class', 'miss')
        .attr('x', 614)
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
    .duration(reduceMotion ? 0 : 700)
    .ease(d3.easeCubicOut)
    .attr('cx', (d) => (d.year ? raceX(d.year) : raceX(2100)))
    .attr('fill', color)
    .attr('opacity', (d) => (d.year ? 1 : 0));
  g.select('.lbl')
    .transition()
    .duration(reduceMotion ? 0 : 700)
    .ease(d3.easeCubicOut)
    .attr('x', (d) => (d.year ? raceX(d.year) : raceX(2100)))
    .attr('fill', color)
    .attr('opacity', (d) => (d.year ? 1 : 0))
    .text((d) => d.year || '');
  g.select('.miss')
    .transition()
    .duration(reduceMotion ? 0 : 400)
    .attr('opacity', (d) => (d.year ? 0 : 1));
  d3.select('#raceSubtitle').text(DATA[scenario].label);

  const arcticYear = crossing[scenario][0];
  const globalYear = crossing[scenario][2];
  const insightEl = $('#raceInsight');
  if (insightEl) {
    const shortName = ArcticState.SCENARIOS[scenario].short;
    if (arcticYear && globalYear) {
      insightEl.textContent = `Under ${shortName} emissions, the Arctic crosses +3°C in ${arcticYear} — ${globalYear - arcticYear} years before the global mean (${globalYear}).`;
    } else if (arcticYear) {
      insightEl.textContent = `Under ${shortName} emissions, only the Arctic reaches +3°C (${arcticYear}); the global average stays below +3°C through 2100.`;
    }
  }
}

function renderJourneyPass() {
  const guessEl = $('#passGuessValue');
  const modelEl = $('#passModelValue');
  const differenceEl = $('#passDifferenceValue');
  const summaryEl = $('#passPredictionSummary');
  if (!guessEl || !modelEl || !differenceEl || !summaryEl) return;

  if (!journeyRecord) {
    guessEl.textContent = '—';
    modelEl.textContent = '—';
    differenceEl.textContent = '—';
    modelEl.style.removeProperty('color');
    summaryEl.textContent = 'Reveal your prediction in Chapter 01 to personalize this ticket.';
    return;
  }

  const originalGuess = journeyRecord.guess;
  const scenario = journeyRecord.scenario;
  const model = DATA[scenario];
  const scenarioInfo = ArcticState.SCENARIOS[scenario];
  const difference = Math.abs(model.a - originalGuess);
  const direction = originalGuess < model.a ? 'below' : originalGuess > model.a ? 'above' : 'equal to';
  const pathway = scenarioInfo?.label.split(' · ')[1]?.toLowerCase() || model.label.toLowerCase();

  guessEl.textContent = `+${originalGuess.toFixed(1)}°C`;
  modelEl.textContent = `+${model.a.toFixed(1)}°C`;
  modelEl.style.color = model.color;
  differenceEl.textContent = `${difference.toFixed(1)}°C`;
  summaryEl.textContent = difference === 0
    ? `Your prediction matched the ${pathway} CanESM5 projection (2081–2100 average).`
    : `Your +${originalGuess.toFixed(1)}°C prediction was ${difference.toFixed(1)}°C ${direction} the ${pathway} CanESM5 projection (2081–2100 average).`;
}

function firstTrailingCrossing(years, values, threshold, windowLen) {
  for (let i = windowLen - 1; i < years.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = i - windowLen + 1; j <= i; j++) {
      if (values[j] != null) {
        sum += values[j];
        count += 1;
      }
    }
    if (count === windowLen && sum / windowLen >= threshold) {
      return years[i];
    }
  }
  return null;
}

function assetUrl(relPath) {
  const script = document.querySelector('script[src*="main.js"]');
  if (script && script.src) {
    return new URL('../' + relPath.replace(/^\//, ''), script.src).href;
  }
  const base = document.querySelector('base')?.href || document.baseURI;
  return new URL(relPath, base).href;
}

async function hydrateDataSummaries() {
  try {
    const [arcticRes, globalRes, summaryRes] = await Promise.all([
      fetch(assetUrl('data/arctic_mean_timeseries.json')),
      fetch(assetUrl('data/global_anomalies.json')),
      fetch(assetUrl('data/summary.json')),
    ]);
    if (!arcticRes.ok || !globalRes.ok || !summaryRes.ok) return;
    const [arcticJson, globalJson, summaryJson] = await Promise.all([
      arcticRes.json(),
      globalRes.json(),
      summaryRes.json(),
    ]);

    const years = arcticJson.years || [];
    const i0 = years.indexOf(2081);
    const i1 = years.indexOf(2100);
    const expByKey = { low: 'ssp126', mid: 'ssp245', high: 'ssp585' };
    const labelByKey = { low: 'SSP1-2.6', mid: 'SSP2-4.5', high: 'SSP5-8.5' };

    Object.entries(expByKey).forEach(([key, exp]) => {
      const series = arcticJson.arcticMean?.[exp];
      if (series && i0 >= 0 && i1 >= i0) {
        const slice = series.slice(i0, i1 + 1).filter((v) => v != null);
        if (slice.length) {
          DATA[key].a = Math.round((slice.reduce((acc, v) => acc + v, 0) / slice.length) * 10) / 10;
        }
        crossing[key][0] = firstTrailingCrossing(years, series, 3.0, 10);
      }

      const summaryVal = summaryJson?.end_century_means_c?.[labelByKey[key]];
      if (typeof summaryVal === 'number') {
        DATA[key].g = Math.round(summaryVal * 10) / 10;
      }

      const globalRows = Array.isArray(globalJson)
        ? globalJson.filter((r) => r.experiment === exp).sort((a, b) => a.year - b.year)
        : [];
      if (globalRows.length) {
        crossing[key][2] = firstTrailingCrossing(
          globalRows.map((r) => r.year),
          globalRows.map((r) => r.anomaly_c),
          3.0,
          10
        );
      }
    });

    renderComparison();
    renderGuess();
    renderRace();
    renderJourneyPass();
  } catch (err) {
    console.warn('Summary hydration fallback active:', err);
  }
}

ArcticState.subscribe((_st, changed) => {
  if (changed.scenario) {
    syncScenarioButtons();
    renderComparison();
    renderGuess();
    renderRace();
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
  $$('#sideToc a').forEach((a) => {
    const on = a.dataset.target === current.id;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

syncScenarioButtons();
renderComparison();
renderGuess();
renderRace();
renderJourneyPass();
onScroll();
syncHowto();
hydrateDataSummaries();

const restartBtn = $('#restartBtn');
if (restartBtn) {
  restartBtn.addEventListener('click', (e) => {
    e.preventDefault();
    guess = DEFAULT_GUESS;
    shown = false;
    hasGuessed = false;
    hasPickedScenario = true; // keep default High selected
    journeyRecord = null;
    ArcticState.setScenario('high');
    ArcticState.setYear(2050);
    ArcticState.clearSelectedLocation();
    $('#guessPlot')?.classList.remove('used');
    $('#result')?.classList.remove('show');
    const revealBtn = $('#revealBtn');
    if (revealBtn) revealBtn.textContent = 'Reveal the future ↗';
    renderGuess();
    renderRace();
    renderJourneyPass();
    syncHowto();
    history.replaceState(null, '', '#start');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
}

// Chapter 03 primary visualizations
PolarMap.init();
TimeChart.init();
StoryEnhancements.init();

// Scroll-over sticky offset helper (keeps tall pinned sections fully scrollable)
(function initStickyOffsets() {
  const pinned = ['#start'].map((s) => $(s)).filter(Boolean);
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
