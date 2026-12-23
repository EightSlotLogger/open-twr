"""Fetch split- and dividend-adjusted daily closes for SPY, QQQ, and VTI into data/benchmarks.json.

Designed to run via free GitHub Actions cron every weekday post-close ($0/month).
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import yfinance as yf

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "data" / "benchmarks.json"
OUT_JS_PATH = ROOT / "data" / "benchmarks.js"
SYMBOLS = ("SPY", "QQQ", "VTI")
START_DATE = "2015-01-01"


def main() -> None:
    series: dict[str, dict[str, float]] = {}
    all_dates: set[str] = set()

    for sym in SYMBOLS:
        df = yf.download(
            sym,
            start=START_DATE,
            auto_adjust=True,
            progress=False,
            threads=False,
        )
        if df is None or df.empty or "Close" not in df.columns:
            raise RuntimeError(f"Failed to download {sym} from yfinance.")
        close = df["Close"]
        if hasattr(close, "iloc") and close.ndim == 2:
            close = close.iloc[:, 0]
        close = close.dropna()
        sym_map: dict[str, float] = {}
        for ts, val in close.items():
            px = float(val)
            if px > 0.0:
                ds = ts.strftime("%Y-%m-%d")
                sym_map[ds] = round(px, 4)
                all_dates.add(ds)
        series[sym] = sym_map

    sorted_dates = sorted(all_dates)
    compact: dict[str, list[float | None]] = {}
    for sym in SYMBOLS:
        smap = series[sym]
        vals: list[float | None] = []
        last_v: float | None = None
        for d in sorted_dates:
            v = smap.get(d, last_v)
            if v is not None:
                last_v = v
            vals.append(v)
        compact[sym] = vals

    payload = {
        "updated_utc": datetime.now(tz=UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "start_date": sorted_dates[0] if sorted_dates else START_DATE,
        "end_date": sorted_dates[-1] if sorted_dates else "",
        "dates": sorted_dates,
        "closes": compact,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    raw_json = json.dumps(payload, separators=(",", ":"))
    OUT_PATH.write_text(raw_json, encoding="utf-8")
    OUT_JS_PATH.write_text(f"window.OPEN_TWR_BENCHMARKS = {raw_json};\n", encoding="utf-8")
    print(
        f"[OK] Wrote {OUT_PATH} & {OUT_JS_PATH.name} ({len(sorted_dates)} sessions, "
        f"{payload['start_date']}..{payload['end_date']}, {OUT_PATH.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    main()
