# Climate data

## Browser-ready exports (used by the site)

| File | Contents |
|---|---|
| `arctic_tas_grid.json` | Arctic map grid (≥60°N): cell geometry once, annual temperature anomalies by scenario/year (2015–2100) |
| `arctic_mean_timeseries.json` | Latitude-weighted Arctic (≥66.5°N) annual mean anomalies for SSP1-2.6 / SSP2-4.5 / SSP5-8.5 |
| `ne_110m_coastline.geojson` | Natural Earth 110m coastlines for polar map outlines |
| `global_anomalies.json` | Global mean annual anomalies (supporting / legacy) |
| `summary.json` | End-century global summary metadata |
| `model_endcentury_anomalies.csv` | Multi-model end-century global anomalies |
| `nsidc_september_extent.json` | Observed Northern Hemisphere September monthly sea-ice extent, 1979–2026 (NSIDC Sea Ice Index v4) |

## Source NetCDF (local preprocessing only)

`canesm5_tas_annual.nc` — CanESM5 `r1i1p1f1`, annual mean near-surface air temperature (`tas`) in °C, experiments `historical` / `ssp126` / `ssp245` / `ssp585`, years 1850–2100, native `gn` grid (64×128).

Do not rely on uploading this ~33 MB file to Git for the live site; regenerate the JSON extracts instead.

## Preprocessing

```bash
pip install xarray netCDF4 h5netcdf numpy
python scripts/preprocess_arctic_tas.py
```

Methodology:

- Source CMIP6 near-surface temperature (`tas`) for CanESM5 r1i1p1f1, historical and SSP1-2.6 / SSP2-4.5 / SSP5-8.5.
- Values in the NetCDF are already annual means in °C (not Kelvin).
- Anomalies = each year’s grid cell minus the 1995–2014 historical climatological mean at that cell.
- Map extract: latitudes ≥ 60°N (geographic context).
- Arctic regional average: latitudes ≥ 66.5°N, area-weighted by Δ(sin φ).
- Years: 2015–2100 (annual). Missing cells are exported as `null`.
- Fixed color domain is written into `arctic_tas_grid.json` metadata from the observed anomaly distribution.

Validated 2081–2100 Arctic means (≈ proposal figures): SSP1-2.6 ~6.2°C, SSP2-4.5 ~9.2°C, SSP5-8.5 ~14.3°C.

Data source: https://console.cloud.google.com/storage/browser/cmip6

## Observed sea ice

The sea-ice chapter uses the NSIDC Sea Ice Index Version 4 Northern Hemisphere September monthly extent series. Values are satellite observations in millions of square kilometers, not CanESM5 projections. The checked source CSV is:

`https://noaadata.apps.nsidc.org/NOAA/G02135/north/monthly/data/N_09_extent_v4.0.csv`
