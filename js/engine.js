/**
 * Open-TWR Core Financial Math Engine (100% browser-local, zero dependencies).
 *
 * Implements:
 *   - Institutional Time-Weighted Return (TWR) chain-linking across external cashflows
 *   - Annualized CAGR & Max Drawdown
 *   - Money-Weighted Return (XIRR via damped Newton-Raphson + bisection fallback)
 *   - Benchmark Alignment (SPY / QQQ / VTI cumulative return anchored to 0% at d0)
 *   - Public Market Equivalent (PME: exact same deposit/withdrawal schedule invested into SPY/QQQ/VTI)
 */

(function (globalScope) {
  "use strict";

  function parseIsoDate(dateStr) {
    const parts = String(dateStr).split("-");
    if (parts.length !== 3) return NaN;
    return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function daysBetween(d0, d1) {
    return (parseIsoDate(d1) - parseIsoDate(d0)) / 86400000;
  }

  /**
   * Compute chain-linked TWR series from sorted ValuationPoints [{date, nav}] and
   * ExternalCashFlows [{date, amount}] (+ deposit, - withdrawal).
   *
   * For each interval (d_prev, V_prev) -> (d_cur, V_cur):
   *   cf = sum(flow.amount for d_prev < flow.date <= d_cur)
   *   r  = (V_cur - cf) / V_prev - 1
   */
  function computeTwrSeries(valuations, cashflows) {
    if (!Array.isArray(valuations) || valuations.length < 2) {
      throw new Error("At least 2 valuation points are required to compute TWR.");
    }
    const pts = valuations
      .filter((p) => p && p.date && Number.isFinite(p.nav) && p.nav > 0)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    // Deduplicate same-day valuations (keep latest)
    const dedup = [];
    for (const p of pts) {
      if (dedup.length > 0 && dedup[dedup.length - 1].date === p.date) {
        dedup[dedup.length - 1] = p;
      } else {
        dedup.push(p);
      }
    }
    if (dedup.length < 2) {
      throw new Error("At least 2 distinct valuation dates are required.");
    }

    const flows = (cashflows || [])
      .filter((f) => f && f.date && Number.isFinite(f.amount) && Math.abs(f.amount) > 1e-9)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    let twrIdx = 1.0;
    let peakIdx = 1.0;
    let maxDd = 0.0;
    const series = [{ date: dedup[0].date, twrPct: 0.0, idx: 1.0, nav: dedup[0].nav, cf: 0.0 }];

    for (let i = 1; i < dedup.length; i++) {
      const prev = dedup[i - 1];
      const cur = dedup[i];
      let cf = 0.0;
      for (const f of flows) {
        if (f.date > prev.date && f.date <= cur.date) {
          cf += f.amount;
        }
      }
      const stepRet = (cur.nav - cf) / prev.nav - 1.0;
      twrIdx *= Math.max(0.0, 1.0 + stepRet);
      if (twrIdx > peakIdx) peakIdx = twrIdx;
      const dd = peakIdx > 0 ? twrIdx / peakIdx - 1.0 : 0.0;
      if (dd < maxDd) maxDd = dd;
      series.push({
        date: cur.date,
        twrPct: (twrIdx - 1.0) * 100.0,
        idx: twrIdx,
        nav: cur.nav,
        cf,
      });
    }

    const totalDays = daysBetween(dedup[0].date, dedup[dedup.length - 1].date);
    const totalTwr = twrIdx - 1.0;
    const cagrPct =
      totalDays >= 30 && twrIdx > 0
        ? (Math.pow(twrIdx, 365.0 / totalDays) - 1.0) * 100.0
        : null;

    return {
      series,
      totalTwrPct: totalTwr * 100.0,
      cagrPct,
      maxDrawdownPct: maxDd * 100.0,
      startDate: dedup[0].date,
      endDate: dedup[dedup.length - 1].date,
      totalDays,
    };
  }

  /**
   * Compute annualized XIRR (Money-Weighted Return) given initial NAV, external cashflows, and ending NAV.
   * Sign convention: initial investment & deposits are negative (investor outflow),
   * withdrawals & ending NAV are positive (investor inflow).
   */
  function computeXirrPct(startDate, startNav, cashflows, endDate, endNav) {
    const totalDays = daysBetween(startDate, endDate);
    if (!(totalDays >= 7) || !(startNav > 0) || !(endNav > 0)) return null;

    const events = [{ t: 0.0, amt: -startNav }];
    for (const f of cashflows || []) {
      if (f.date > startDate && f.date <= endDate && Number.isFinite(f.amount)) {
        const t = daysBetween(startDate, f.date) / 365.0;
        events.push({ t, amt: -f.amount });
      }
    }
    events.push({ t: totalDays / 365.0, amt: endNav });

    function npv(r) {
      let s = 0.0;
      for (const e of events) {
        s += e.amt / Math.pow(1.0 + r, e.t);
      }
      return s;
    }

    // Bisection over [-0.95, 10.0] for guaranteed numerical stability
    let lo = -0.95;
    let hi = 10.0;
    let fLo = npv(lo);
    let fHi = npv(hi);
    if (!Number.isFinite(fLo) || !Number.isFinite(fHi) || fLo * fHi > 0) {
      return null;
    }
    for (let iter = 0; iter < 80; iter++) {
      const mid = 0.5 * (lo + hi);
      const fMid = npv(mid);
      if (Math.abs(fMid) < 1e-7 || hi - lo < 1e-7) {
        return mid * 100.0;
      }
      if (fLo * fMid <= 0) {
        hi = mid;
        fHi = fMid;
      } else {
        lo = mid;
        fLo = fMid;
      }
    }
    return 0.5 * (lo + hi) * 100.0;
  }

  function lookupPriceOnOrBefore(benchDates, benchCloses, targetDate) {
    if (!benchDates || benchDates.length === 0) return null;
    let lo = 0;
    let hi = benchDates.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (benchDates[mid] <= targetDate) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best < 0) best = 0;
    const px = benchCloses[best];
    return Number.isFinite(px) && px > 0 ? px : null;
  }

  /**
   * Align benchmark cumulative return (%) to the portfolio's exact valuation dates.
   */
  function alignBenchmarkSeries(dates, benchDates, benchCloses) {
    if (!dates || dates.length === 0 || !benchDates || benchDates.length === 0) {
      return dates ? dates.map(() => 0.0) : [];
    }
    const p0 = lookupPriceOnOrBefore(benchDates, benchCloses, dates[0]);
    if (!p0) return dates.map(() => 0.0);
    return dates.map((d) => {
      const px = lookupPriceOnOrBefore(benchDates, benchCloses, d) || p0;
      return (px / p0 - 1.0) * 100.0;
    });
  }

  /**
   * Public Market Equivalent (PME): simulate investing the user's exact initial NAV and
   * external cashflows into a benchmark ETF (SPY/QQQ/VTI) on the exact same dates.
   */
  function computePmeSummary(startDate, startNav, cashflows, endDate, benchDates, benchCloses, endNav) {
    const p0 = lookupPriceOnOrBefore(benchDates, benchCloses, startDate);
    const pEnd = lookupPriceOnOrBefore(benchDates, benchCloses, endDate);
    if (!p0 || !pEnd || !(startNav > 0)) return null;

    let shares = startNav / p0;
    let netInvested = startNav;
    for (const f of cashflows || []) {
      if (f.date > startDate && f.date <= endDate && Number.isFinite(f.amount)) {
        const px = lookupPriceOnOrBefore(benchDates, benchCloses, f.date);
        if (px && px > 0) {
          shares += f.amount / px;
          netInvested += f.amount;
        }
      }
    }
    const endVal = shares * pEnd;
    const pmeXirrPct = computeXirrPct(startDate, startNav, cashflows, endDate, endVal);
    const simplePct = netInvested > 0 ? (endVal / netInvested - 1.0) * 100.0 : null;
    const wealthEdgePct =
      Number.isFinite(endNav) && endNav > 0 && endVal > 0
        ? (endNav / endVal - 1.0) * 100.0
        : null;
    return {
      pmeXirrPct,
      simplePct,
      endingMultiple: netInvested > 0 ? endVal / netInvested : null,
      wealthEdgePct,
    };
  }

  /**
   * Slice valuations and cashflows to [startDate, endDate] inclusive.
   * Only cashflows strictly AFTER the slice's first valuation date and <= last valuation date
   * are kept (cashflows on/before the first snapshot are already reflected in the starting NAV).
   */
  function sliceDataByDateRange(valuations, cashflows, startDate, endDate) {
    const sortedVals = (valuations || [])
      .filter((p) => p && p.date && Number.isFinite(p.nav) && p.nav > 0)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    const filteredVals = sortedVals.filter(
      (p) => (!startDate || p.date >= startDate) && (!endDate || p.date <= endDate)
    );
    if (filteredVals.length < 2) {
      return {
        valuations: filteredVals,
        cashflows: [],
        error: "Selected date range has fewer than 2 valuation snapshots. Widen the range to compute TWR.",
      };
    }
    const firstDate = filteredVals[0].date;
    const lastDate = filteredVals[filteredVals.length - 1].date;
    const filteredFlows = (cashflows || []).filter(
      (f) => f && f.date > firstDate && f.date <= lastDate && Number.isFinite(f.amount)
    );
    return {
      valuations: filteredVals,
      cashflows: filteredFlows,
      error: null,
    };
  }

  /**
   * Given an array of [{ symbol, label, edgePct, benchReturnPct }], find the highest (best relative)
   * and lowest (toughest/worst relative) benchmark comparison on a single signed number line
   * (Your Portfolio minus Benchmark). Preserves exact monotonic meaning across all-winning,
   * mixed, and all-losing scenarios without abs() sign inversions.
   */
  function computeMultiBenchExtremes(items) {
    const valid = (items || []).filter((x) => x && Number.isFinite(x.edgePct));
    if (valid.length === 0) return { best: null, worst: null, ranked: [] };
    const ranked = valid.slice().sort((a, b) => b.edgePct - a.edgePct);
    return {
      best: ranked[0],
      worst: ranked[ranked.length - 1],
      ranked,
    };
  }

  const OpenTwrEngine = {
    computeTwrSeries,
    computeXirrPct,
    alignBenchmarkSeries,
    computePmeSummary,
    lookupPriceOnOrBefore,
    sliceDataByDateRange,
    computeMultiBenchExtremes,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = OpenTwrEngine;
  }
  globalScope.OpenTwrEngine = OpenTwrEngine;
})(typeof window !== "undefined" ? window : globalThis);
