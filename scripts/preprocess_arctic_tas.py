#!/usr/bin/env python3
"""
Preprocess CanESM5 annual tas into browser-ready Arctic anomaly JSON.

Input:  data/canesm5_tas_annual.nc
Outputs:
  data/arctic_tas_grid.json        — grid geometry + per-scenario/year cell anomalies
  data/arctic_mean_timeseries.json — latitude-weighted Arctic (>=66.5N) means

Anomalies = annual tas (°C) minus 1995–2014 historical climatology at each grid cell.
Requires: xarray, netCDF4/h5netcdf, numpy
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import xarray as xr

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "canesm5_tas_annual.nc"
OUT_GRID = ROOT / "data" / "arctic_tas_grid.json"
OUT_MEAN = ROOT / "data" / "arctic_mean_timeseries.json"

MAP_LAT_MIN = 60.0
ARCTIC_LAT_MIN = 66.5
YEAR_MIN = 2015
YEAR_MAX = 2100
BASELINE_START = 1995
BASELINE_END = 2014

SCENARIO_MAP = {
    "ssp126": {"key": "low", "label": "SSP1-2.6", "plain": "Low emissions — strong mitigation"},
    "ssp245": {"key": "mid", "label": "SSP2-4.5", "plain": "Middle emissions — middle of the road"},
    "ssp585": {"key": "high", "label": "SSP5-8.5", "plain": "High emissions — fossil-fuel intensive"},
}


def lat_edges(lats: np.ndarray) -> np.ndarray:
    """Cell edges for irregular Gaussian latitudes; outer edges to ±90."""
    edges = np.empty(lats.size + 1, dtype=float)
    edges[1:-1] = 0.5 * (lats[:-1] + lats[1:])
    edges[0] = -90.0
    edges[-1] = 90.0
    return edges


def lon_edges(lons: np.ndarray) -> np.ndarray:
    step = float(np.median(np.diff(lons)))
    edges = np.empty(lons.size + 1, dtype=float)
    edges[:-1] = lons - step / 2.0
    edges[-1] = lons[-1] + step / 2.0
    return edges


def area_weights(lats: np.ndarray, lat0: np.ndarray, lat1: np.ndarray) -> np.ndarray:
    """Relative cell area ∝ Δ(sin φ); proportional weights for averaging."""
    return np.abs(np.sin(np.deg2rad(lat1)) - np.sin(np.deg2rad(lat0)))


def round_or_none(v: float, nd: int = 2):
    if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
        return None
    return round(float(v), nd)


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"Missing source file: {SRC}")

    ds = xr.open_dataset(SRC)
    print("Opened", SRC)
    print("  dims:", dict(ds.sizes))
    print("  attrs:", {k: ds.attrs.get(k) for k in ("source_id", "member_id", "units", "baseline", "description")})

    tas = ds["tas"]
    lats = ds["lat"].values.astype(float)
    lons = ds["lon"].values.astype(float)
    years_all = ds["year"].values.astype(int)

    hist = tas.sel(experiment="historical", year=slice(BASELINE_START, BASELINE_END))
    if hist.year.size != (BASELINE_END - BASELINE_START + 1):
        raise SystemExit(f"Expected {BASELINE_END - BASELINE_START + 1} baseline years, got {hist.year.size}")
    baseline = hist.mean(dim="year")

    lat_i = np.where(lats >= MAP_LAT_MIN)[0]
    map_lats = lats[lat_i]
    edges_lat = lat_edges(lats)
    edges_lon = lon_edges(lons)

    cells = []
    for ii, li in enumerate(lat_i):
        la0, la1 = float(edges_lat[li]), float(edges_lat[li + 1])
        aw = float(area_weights(map_lats, np.array([la0]), np.array([la1]))[0])
        for lj, lo in enumerate(lons):
            lo0, lo1 = float(edges_lon[lj]), float(edges_lon[lj + 1])
            cells.append(
                {
                    "i": ii,
                    "j": int(lj),
                    "lat": round(float(map_lats[ii]), 4),
                    "lon": round(float(lo), 4),
                    "lat0": round(la0, 4),
                    "lat1": round(la1, 4),
                    "lon0": round(lo0, 4),
                    "lon1": round(lo1, 4),
                    "w": round(aw, 8),
                    "arctic": bool(map_lats[ii] >= ARCTIC_LAT_MIN),
                }
            )

    years = list(range(YEAR_MIN, YEAR_MAX + 1))
    year_idx = {int(y): k for k, y in enumerate(years_all)}

    values = {}
    arctic_mean = {}
    all_vals = []

    for exp, meta in SCENARIO_MAP.items():
        anom = tas.sel(experiment=exp) - baseline
        year_rows = []
        mean_series = []
        for y in years:
            if y not in year_idx:
                raise SystemExit(f"Missing year {y} in source for {exp}")
            slab = anom.sel(year=y).values  # lat × lon
            row = []
            num = 0.0
            den = 0.0
            for cell in cells:
                li = lat_i[cell["i"]]
                v = slab[li, cell["j"]]
                if not np.isfinite(v):
                    row.append(None)
                    continue
                rv = round(float(v), 2)
                row.append(rv)
                all_vals.append(float(v))
                if cell["arctic"]:
                    num += float(v) * cell["w"]
                    den += cell["w"]
            year_rows.append(row)
            mean_series.append(round(num / den, 3) if den > 0 else None)
        values[exp] = year_rows
        arctic_mean[exp] = mean_series
        # Validate 2081–2100 against proposal figures
        i0, i1 = years.index(2081), years.index(2100)
        end_mean = float(np.nanmean(mean_series[i0 : i1 + 1]))
        print(f"  {meta['label']} 2081–2100 Arctic mean: {end_mean:.2f} °C")

    arr = np.asarray(all_vals, dtype=float)
    p01, p99 = np.percentile(arr, [1, 99])
    vmin, vmax = float(arr.min()), float(arr.max())
    # Fixed diverging domain centered at 0; pad slightly beyond observed range
    color_domain = [round(min(-4.0, math.floor(vmin)), 1), 0.0, round(max(20.0, math.ceil(vmax)), 1)]
    print(f"  anomaly range [{vmin:.2f}, {vmax:.2f}]  p01/p99 [{p01:.2f}, {p99:.2f}]")
    print(f"  colorDomain {color_domain}")

    grid = {
        "meta": {
            "source_id": "CanESM5",
            "member_id": "r1i1p1f1",
            "variable_id": "tas",
            "units": "degC",
            "baseline": "1995-2014",
            "baseline_note": (
                "Anomalies are annual near-surface air temperature minus the "
                "1995–2014 historical climatology at each grid cell. Values are "
                "in °C (equivalent to K differences)."
            ),
            "map_lat_min": MAP_LAT_MIN,
            "arctic_lat_min": ARCTIC_LAT_MIN,
            "arctic_mean_note": (
                f"Arctic averages use cells with latitude ≥ {ARCTIC_LAT_MIN}°N, "
                "weighted by cell area (Δ sin φ)."
            ),
            "years": [YEAR_MIN, YEAR_MAX],
            "temporal_resolution": "annual",
            "grid": "native CanESM5 gn (approx. 2.8°)",
            "scenarios": SCENARIO_MAP,
            "colorDomain": color_domain,
            "nCells": len(cells),
            "nYears": len(years),
        },
        "years": years,
        "lats": [round(float(x), 4) for x in map_lats],
        "lons": [round(float(x), 4) for x in lons],
        "cells": cells,
        "values": values,
    }

    mean_out = {
        "meta": {
            "source_id": "CanESM5",
            "member_id": "r1i1p1f1",
            "baseline": "1995-2014",
            "arctic_lat_min": ARCTIC_LAT_MIN,
            "units": "degC",
            "temporal_resolution": "annual",
            "scenarios": SCENARIO_MAP,
        },
        "years": years,
        "arcticMean": arctic_mean,
    }

    OUT_GRID.write_text(json.dumps(grid, separators=(",", ":")), encoding="utf-8")
    OUT_MEAN.write_text(json.dumps(mean_out, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT_GRID} ({OUT_GRID.stat().st_size / 1e6:.2f} MB)")
    print(f"Wrote {OUT_MEAN} ({OUT_MEAN.stat().st_size / 1e3:.1f} KB)")


if __name__ == "__main__":
    main()
