# ❄️ Guess the Arctic: A Journey to 2100

**DSC 106 — Interactive Climate Visualization**

An immersive, interactive climate-storytelling website where readers guess how much the Arctic will warm, compare their prediction with CMIP6 projections, explore a polar map, and compare regional warming across emissions scenarios.

## Current status

Final site is live: guess-the-warming reveal, Arctic-vs-global dumbbell, Arctic Time Machine (CanESM5 polar map + linked chart), +3°C race milestones, and a closing takeaway. Arctic and global end-century values / crossing years hydrate from exported JSON; midlatitude and tropic race years follow the project proposal analysis (disclosed in-site).

Public site: https://miatrn20.github.io/Guess-the-Arctic-Journey-to-2100/

## How to run locally

1. Download or clone the repository.
2. Open the folder in VS Code.
3. For a simple first preview, open `index.html` in a browser. For data-loading work, use a local server (e.g., VS Code Live Server or `python3 -m http.server 8000`) and visit `http://localhost:8000`.
4. No install step. D3 v7 loads from jsDelivr, so you need internet.

## Repository structure

```text
Guess-the-Arctic-Journey-to-2100/   (site files live at repo root for GitHub Pages)
├── index.html          # Five-page-chapter layout
├── css/
│   └── styles.css      # Colors, layout, responsive styles
├── js/
│   ├── state.js        # Shared year / scenario / location state
│   ├── polar-map.js    # Chapter 02 polar map
│   ├── time-chart.js   # Chapter 02 linked line chart
│   └── main.js         # Guess, comparison, race + bootstrapping
├── data/
│   ├── arctic_tas_grid.json          # Browser-ready Arctic gridded anomalies
│   ├── arctic_mean_timeseries.json   # Arctic (≥66.5°N) mean series
│   ├── ne_110m_coastline.geojson
│   └── README.md
├── scripts/
│   └── preprocess_arctic_tas.py
├── docs/
│   └── PROJECT_PLAN.md
├── CONTRIBUTING.md
└── README.md
```

## Visualizations

| Component | What it does |
|---|---|
| Guess the warming | Drag/slider guess for 2100, then reveal vs CanESM5 2081–2100 mean |
| Arctic vs. planet | Dumbbell chart of global vs Arctic end-century warming by scenario |
| Arctic Time Machine | Polar anomaly map (2015–2100) with Play, scenario switch, and linked cell trajectories |
| Three Futures + scroll reveal | Synchronized SSP1-2.6 / SSP2-4.5 / SSP5-8.5 comparison and reversible low/high future scene |
| Sea ice & polar bears | NSIDC September sea-ice observations with a year slider and ecological context |
| Race to +3°C | First year each region’s 10-year mean exceeds +3°C |

## Data and model

Project proposal: CanESM5 (r1i1p1f1), CMIP6 near-surface air temperature (`tas`), 1995–2014 baseline, latitude-weighted means, Arctic north of 66.5°N. Scenarios: SSP1-2.6, SSP2-4.5, SSP5-8.5. Example end-century Arctic values in the proposal: +6.2°C, +9.2°C, +14.3°C (2081–2100). These are **one model's projections**, not universal climate forecasts.

See `data/README.md` for provenance and preprocessing. Browser extracts: `arctic_tas_grid.json` and `arctic_mean_timeseries.json` (regenerate with `python scripts/preprocess_arctic_tas.py`).

## Deployment

GitHub Pages → **Settings** → **Pages** → **Deploy from a branch** → `main` → `/ (root)` → **Save**. A public repo is generally simplest with GitHub Free. Site URL will follow `https://miatrn20.github.io/Guess-the-Arctic-Journey-to-2100/` after successful deployment.

## Team workflow

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before editing. Each teammate should work on a separate branch and open a pull request; avoid direct commits to `main` after initial setup.

## Credits

Course: DSC 106. Team: Patrick Wu, Hannah Tran, Yuki Saeli, Mia Tran. Climate data source: CMIP6 public archive (Google Cloud). Visualizations and all claims must be validated before release.
