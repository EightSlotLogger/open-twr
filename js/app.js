/**
 * Open-TWR Streamlined Zero-Jargon Controller, Interactive Chart & Privacy PNG Exporter.
 * Zero external dependencies. 100% browser-local execution.
 */

(function () {
  "use strict";

  const Engine = window.OpenTwrEngine;
  const Parsers = window.OpenTwrParsers;

  const BENCH_SYMBOLS = ["SPY", "QQQ", "VTI"];
  const BENCH_NAMES = {
    SPY: "S&P 500 (SPY)",
    QQQ: "Nasdaq (QQQ)",
    VTI: "Total US (VTI)",
  };
  const BENCH_COLORS = {
    SPY: "#38BDF8",
    QQQ: "#A78BFA",
    VTI: "#F59E0B",
  };

  const state = {
    benchmarks: null,
    selectedBench: "SPY",
    isDemo: true,
    parsed: null,
    activeCashflows: [],
    rangePreset: "ALL",
    rangeStart: "",
    rangeEnd: "",
    minDate: "",
    maxDate: "",
    twr: null,
    xirrPct: null,
    benchSeries: [],
    pme: null,
    allBenchSeries: {},
    allPme: {},
    all3Extremes: null,
    sourceLabel: "",
  };

  // DOM Elements
  const dropOverlay = document.getElementById("drop-overlay");
  const csvInput = document.getElementById("csv-input");
  const btnTheme = document.getElementById("btn-theme");
  const btnOpenInput = document.getElementById("btn-open-input");
  const btnPickModal = document.getElementById("btn-pick-modal");
  const modalDropzone = document.getElementById("modal-dropzone");
  const btnCloseGuide = document.getElementById("btn-close-guide");
  const guideModal = document.getElementById("guide-modal");
  const manualRowsBody = document.getElementById("manual-rows-body");
  const manualErr = document.getElementById("manual-err");
  const btnAddRow = document.getElementById("btn-add-row");
  const btnRunManual = document.getElementById("btn-run-manual");
  const btnTemplate = document.getElementById("btn-template");
  const btnResetDemo = document.getElementById("btn-reset-demo");
  const btnShareCard = document.getElementById("btn-share-card");

  const elStatusDot = document.getElementById("status-dot");
  const elStatusText = document.getElementById("status-text");
  const errorBox = document.getElementById("error-box");
  const warnBox = document.getElementById("warn-box");

  const elHeroQuestion = document.getElementById("hero-question");
  const elVerdictBanner = document.getElementById("verdict-banner");
  const elScorePort = document.getElementById("score-port");
  const elScorePortHint = document.getElementById("score-port-hint");
  const elScoreBenchBlock = document.getElementById("score-bench-block");
  const elScoreBestBlock = document.getElementById("score-best-block");
  const elScoreWorstBlock = document.getElementById("score-worst-block");
  const elScoreBenchLabel = document.getElementById("score-bench-label");
  const elScoreBench = document.getElementById("score-bench");
  const elGapBestDesc = document.getElementById("gap-best-desc");
  const elGapBestNum = document.getElementById("gap-best-num");
  const elGapWorstDesc = document.getElementById("gap-worst-desc");
  const elGapWorstNum = document.getElementById("gap-worst-num");
  const elAll3Legend = document.getElementById("all3-legend");
  const elLegAllPort = document.getElementById("leg-all-port");
  const elLegAllSpy = document.getElementById("leg-all-spy");
  const elLegAllQqq = document.getElementById("leg-all-qqq");
  const elLegAllVti = document.getElementById("leg-all-vti");
  const elChartPeriod = document.getElementById("chart-period");

  const elRangeStart = document.getElementById("range-start");
  const elRangeEnd = document.getElementById("range-end");
  const elMetricCagr = document.getElementById("metric-cagr");
  const elMetricXirr = document.getElementById("metric-xirr");
  const elMetricPmeSub = document.getElementById("metric-pme-sub");
  const elMetricDd = document.getElementById("metric-dd");
  const elMetricRaw = document.getElementById("metric-raw");
  const elMetricRawSub = document.getElementById("metric-raw-sub");

  const elChartSvg = document.getElementById("chart-svg");
  const elChartTooltip = document.getElementById("chart-tooltip");
  const elAuditCount = document.getElementById("audit-count");
  const elAuditBody = document.getElementById("audit-table-body");
  const elBenchUpdated = document.getElementById("bench-updated");

  // Theme Management: System (default) / Light / Dark with instant first-click flip
  const THEME_STORAGE_KEY = "open_twr_theme_pref";
  let themePref = "system";

  function getSystemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }

  function getResolvedTheme() {
    return themePref === "system" ? getSystemTheme() : themePref;
  }

  function applyTheme(rerenderChart = true) {
    const resolved = getResolvedTheme();
    document.documentElement.setAttribute("data-theme", resolved);
    if (btnTheme) {
      if (themePref === "system") {
        btnTheme.textContent = resolved === "light" ? "◐ Auto (Light)" : "◐ Auto (Dark)";
      } else if (themePref === "light") {
        btnTheme.textContent = "☀ Light";
      } else {
        btnTheme.textContent = "☾ Dark";
      }
    }
    if (rerenderChart && state.twr) {
      renderChart();
    }
  }

  function initTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "system") {
        themePref = saved;
      }
    } catch (_err) {
      // ignore storage errors in private mode
    }
    applyTheme(false);

    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const onSysChange = () => {
        if (themePref === "system") applyTheme(true);
      };
      if (mq.addEventListener) mq.addEventListener("change", onSysChange);
      else if (mq.addListener) mq.addListener(onSysChange);
    }

    if (btnTheme) {
      btnTheme.addEventListener("click", () => {
        const resolved = getResolvedTheme();
        if (themePref === "system") {
          // First click ALWAYS flips to the opposite theme for instant visual feedback
          themePref = resolved === "dark" ? "light" : "dark";
        } else if (themePref === "light") {
          themePref = getSystemTheme() === "dark" ? "system" : "dark";
        } else {
          themePref = getSystemTheme() === "light" ? "system" : "light";
        }
        try {
          localStorage.setItem(THEME_STORAGE_KEY, themePref);
        } catch (_err) {
          // ignore
        }
        applyTheme(true);
      });
    }
  }

  function fmtSignedPct(val, digits = 1) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "—";
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(digits)}%`;
  }

  function fmtCurrency(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "—";
    const abs = Math.abs(val);
    const sign = val < 0 ? "-" : val > 0 ? "+" : "";
    return `${sign}$${abs.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function fmtCompactCurrency(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return "—";
    const abs = Math.abs(val);
    const sign = val < 0 ? "-" : val > 0 ? "+" : "";
    if (abs >= 1000) {
      return `${sign}$${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
    }
    return `${sign}$${abs.toFixed(0)}`;
  }

  function setValueClass(el, val) {
    el.classList.remove("pos", "neg", "neutral");
    if (val === null || val === undefined || !Number.isFinite(val)) {
      el.classList.add("neutral");
    } else if (val > 0) {
      el.classList.add("pos");
    } else if (val < 0) {
      el.classList.add("neg");
    } else {
      el.classList.add("neutral");
    }
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.add("show");
  }

  function clearAlerts() {
    errorBox.textContent = "";
    errorBox.classList.remove("show");
    warnBox.textContent = "";
    warnBox.classList.remove("show");
  }

  function showWarnings(warnings) {
    if (warnings && warnings.length > 0) {
      warnBox.textContent = "Note: " + warnings.join(" ");
      warnBox.classList.add("show");
    } else {
      warnBox.textContent = "";
      warnBox.classList.remove("show");
    }
  }

  async function loadBenchmarks() {
    if (window.OPEN_TWR_BENCHMARKS && window.OPEN_TWR_BENCHMARKS.dates) {
      state.benchmarks = window.OPEN_TWR_BENCHMARKS;
    } else {
      try {
        const resp = await fetch("data/benchmarks.json");
        if (resp.ok) {
          state.benchmarks = await resp.json();
        }
      } catch (_err) {
        // Offline file:// fallback handled by data/benchmarks.js script tag
      }
    }
    if (state.benchmarks && elBenchUpdated) {
      elBenchUpdated.textContent = `Market data through ${state.benchmarks.end_date}`;
    }
  }

  function subtractYearsIso(isoDate, years) {
    const parts = String(isoDate).split("-").map(Number);
    if (parts.length !== 3) return isoDate;
    const d = new Date(Date.UTC(parts[0] - years, parts[1] - 1, parts[2]));
    return d.toISOString().slice(0, 10);
  }

  function updateStatusLine() {
    if (state.isDemo) {
      elStatusDot.classList.remove("live");
      elStatusText.textContent =
        "Showing 3-year sample — drop your CSV anywhere to check your own portfolio.";
      btnResetDemo.style.display = "none";
    } else {
      elStatusDot.classList.add("live");
      elStatusText.textContent = `Your file: ${state.sourceLabel} (processed locally on your device)`;
      btnResetDemo.style.display = "inline";
    }
  }

  function setRangePreset(preset) {
    if (!state.parsed) return;
    state.rangePreset = preset;
    document.querySelectorAll(".range-pill").forEach((b) => {
      b.classList.toggle("active-emerald", b.getAttribute("data-range") === preset);
    });

    const minD = state.minDate;
    const maxD = state.maxDate;
    let startD = minD;
    if (preset === "YTD") {
      const yr = maxD.slice(0, 4);
      startD = `${yr}-01-01` > minD ? `${yr}-01-01` : minD;
    } else if (preset === "1Y") {
      const cand = subtractYearsIso(maxD, 1);
      startD = cand > minD ? cand : minD;
    } else if (preset === "3Y") {
      const cand = subtractYearsIso(maxD, 3);
      startD = cand > minD ? cand : minD;
    }
    state.rangeStart = startD;
    state.rangeEnd = maxD;
    elRangeStart.value = startD;
    elRangeEnd.value = maxD;
    applyDateRangeAndRender();
  }

  function applyDateRangeAndRender() {
    if (!state.parsed) return;
    errorBox.textContent = "";
    errorBox.classList.remove("show");

    const sliced = Engine.sliceDataByDateRange(
      state.parsed.valuations,
      state.parsed.cashflows,
      state.rangeStart,
      state.rangeEnd
    );
    if (sliced.error) {
      showError(sliced.error);
      return;
    }

    const twr = Engine.computeTwrSeries(sliced.valuations, sliced.cashflows);
    const firstPt = twr.series[0];
    const lastPt = twr.series[twr.series.length - 1];
    const xirrPct = Engine.computeXirrPct(
      firstPt.date,
      firstPt.nav,
      sliced.cashflows,
      lastPt.date,
      lastPt.nav
    );

    state.activeCashflows = sliced.cashflows;
    state.twr = twr;
    state.xirrPct = xirrPct;
    recomputeBenchmarkAndRender();
  }

  function processCsvText(csvText, sourceLabel, isDemo) {
    clearAlerts();
    try {
      const parsed = Parsers.parseBrokerCsv(csvText);
      showWarnings(parsed.warnings);
      const fullTwr = Engine.computeTwrSeries(parsed.valuations, parsed.cashflows);

      state.isDemo = Boolean(isDemo);
      state.parsed = parsed;
      state.sourceLabel = sourceLabel || parsed.broker;
      state.minDate = fullTwr.startDate;
      state.maxDate = fullTwr.endDate;
      elRangeStart.min = fullTwr.startDate;
      elRangeStart.max = fullTwr.endDate;
      elRangeEnd.min = fullTwr.startDate;
      elRangeEnd.max = fullTwr.endDate;

      updateStatusLine();
      setRangePreset("ALL");
    } catch (err) {
      showError(err && err.message ? err.message : "Could not read that CSV file.");
    }
  }

  function recomputeBenchmarkAndRender() {
    if (!state.twr) return;
    const dates = state.twr.series.map((p) => p.date);
    const benchDates = state.benchmarks ? state.benchmarks.dates : [];
    const firstPt = state.twr.series[0];
    const lastPt = state.twr.series[state.twr.series.length - 1];

    state.allBenchSeries = {};
    state.allPme = {};
    const items = [];

    for (const s of BENCH_SYMBOLS) {
      const closes = state.benchmarks && state.benchmarks.closes ? state.benchmarks.closes[s] : [];
      const aligned = Engine.alignBenchmarkSeries(dates, benchDates, closes);
      const pme = Engine.computePmeSummary(
        firstPt.date,
        firstPt.nav,
        state.activeCashflows,
        lastPt.date,
        benchDates,
        closes,
        lastPt.nav
      );
      state.allBenchSeries[s] = aligned;
      state.allPme[s] = pme;
      const bEnd = aligned.length > 0 ? aligned[aligned.length - 1] : 0;
      const edgePct =
        pme && Number.isFinite(pme.wealthEdgePct)
          ? pme.wealthEdgePct
          : state.twr.totalTwrPct - bEnd;
      items.push({
        symbol: s,
        label: BENCH_NAMES[s],
        edgePct,
        benchReturnPct: bEnd,
      });
    }

    state.all3Extremes = Engine.computeMultiBenchExtremes(items);
    const activeSym = state.selectedBench === "ALL3" ? "SPY" : state.selectedBench;
    state.benchSeries = state.allBenchSeries[activeSym] || [];
    state.pme = state.allPme[activeSym] || null;

    renderView();
    renderChart();
    renderAuditTable();
  }

  function renderView() {
    const twr = state.twr;
    const isAll3 = state.selectedBench === "ALL3";
    const sym = isAll3 ? "SPY" : state.selectedBench;
    const benchLabel = BENCH_NAMES[sym] || sym;
    const benchEnd =
      state.benchSeries.length > 0 ? state.benchSeries[state.benchSeries.length - 1] : 0;

    const firstPt = twr.series[0];
    const lastPt = twr.series[twr.series.length - 1];
    const rawBalancePct = (lastPt.nav / firstPt.nav - 1.0) * 100.0;
    const netFlow = state.activeCashflows.reduce((acc, f) => acc + f.amount, 0);

    // 1. Plain-English Question + Instant Verdict
    elVerdictBanner.classList.remove("win", "lose");

    if (isAll3 && state.all3Extremes && state.all3Extremes.best) {
      const { best, worst, ranked } = state.all3Extremes;
      const beatCount = ranked.filter((x) => x.edgePct >= 0).length;
      elHeroQuestion.textContent = "Did Your Portfolio Beat SPY, QQQ & VTI?";

      if (beatCount === ranked.length) {
        elVerdictBanner.classList.add("win");
        elVerdictBanner.innerHTML = `✅ <span>Yes — you beat all 3 ETFs with the same deposits (SPY, QQQ &amp; VTI)</span>`;
      } else if (beatCount > 0) {
        elVerdictBanner.innerHTML = `⚖️ <span>Mixed — you beat <strong>${beatCount} of 3</strong> ETFs with the same deposits</span>`;
      } else {
        elVerdictBanner.classList.add("lose");
        elVerdictBanner.innerHTML = `❌ <span>No — all 3 ETFs finished ahead with the same deposits</span>`;
      }

      // Show Best & Toughest Matchup directly in the top score row (matching single-ETF layout)
      elScoreBenchBlock.style.display = "none";
      elScoreBestBlock.style.display = "flex";
      elScoreWorstBlock.style.display = "flex";
      elAll3Legend.classList.add("visible");

      elGapBestNum.textContent = fmtSignedPct(best.edgePct, 1);
      setValueClass(elGapBestNum, best.edgePct);
      elGapBestDesc.textContent =
        best.edgePct >= 0
          ? `Biggest lead vs ${best.label}`
          : `Closest to ${best.label}`;

      elGapWorstNum.textContent = fmtSignedPct(worst.edgePct, 1);
      setValueClass(elGapWorstNum, worst.edgePct);
      elGapWorstDesc.textContent =
        worst.edgePct >= 0
          ? `Smallest lead vs ${worst.label}`
          : `Farthest behind ${worst.label}`;

      elLegAllPort.textContent = `Your Portfolio (${fmtSignedPct(twr.totalTwrPct, 1)})`;
      elLegAllSpy.textContent = `SPY (${fmtSignedPct(state.allBenchSeries.SPY[state.allBenchSeries.SPY.length - 1], 1)})`;
      elLegAllQqq.textContent = `QQQ (${fmtSignedPct(state.allBenchSeries.QQQ[state.allBenchSeries.QQQ.length - 1], 1)})`;
      elLegAllVti.textContent = `VTI (${fmtSignedPct(state.allBenchSeries.VTI[state.allBenchSeries.VTI.length - 1], 1)})`;
    } else {
      elScoreBenchBlock.style.display = "flex";
      elScoreBestBlock.style.display = "none";
      elScoreWorstBlock.style.display = "none";
      elAll3Legend.classList.remove("visible");

      elHeroQuestion.textContent = `Did Your Portfolio Beat ${benchLabel}?`;
      const edge =
        state.pme && Number.isFinite(state.pme.wealthEdgePct)
          ? state.pme.wealthEdgePct
          : twr.totalTwrPct - benchEnd;

      if (edge >= 0) {
        elVerdictBanner.classList.add("win");
        elVerdictBanner.innerHTML = `✅ <span>Yes — you ended up <strong>${fmtSignedPct(edge, 1)}</strong> ahead of putting the same deposits into ${sym}</span>`;
      } else {
        elVerdictBanner.classList.add("lose");
        elVerdictBanner.innerHTML = `❌ <span>No — putting the same deposits into ${sym} would have ended <strong>+${Math.abs(edge).toFixed(1)}%</strong> higher</span>`;
      }
    }

    // 2. Main Card Scores
    elScorePort.textContent = fmtSignedPct(twr.totalTwrPct, 1);
    setValueClass(elScorePort, twr.totalTwrPct);

    if (state.activeCashflows.length > 0) {
      elScorePortHint.textContent = `${state.activeCashflows.length} deposit/withdrawal event${state.activeCashflows.length === 1 ? "" : "s"} (${fmtCompactCurrency(netFlow)} net) excluded`;
    } else {
      elScorePortHint.textContent = "No deposits or withdrawals in this period";
    }

    elScoreBenchLabel.textContent = benchLabel;
    elScoreBench.textContent = fmtSignedPct(benchEnd, 1);
    elChartPeriod.textContent = `${twr.startDate} → ${twr.endDate}  ·  ${twr.series.length} snapshots`;

    // 3. Always-Visible Key Stats
    elMetricCagr.textContent = fmtSignedPct(twr.cagrPct, 2);
    setValueClass(elMetricCagr, twr.cagrPct);

    elMetricXirr.textContent = fmtSignedPct(state.xirrPct, 2);
    setValueClass(elMetricXirr, state.xirrPct);

    if (state.pme && Number.isFinite(state.pme.pmeXirrPct)) {
      elMetricPmeSub.textContent = `${sym} same-cash XIRR: ${fmtSignedPct(state.pme.pmeXirrPct, 2)}`;
    } else {
      elMetricPmeSub.textContent = `Same-cash ${sym} XIRR`;
    }

    elMetricDd.textContent = fmtSignedPct(twr.maxDrawdownPct, 2);
    setValueClass(elMetricDd, twr.maxDrawdownPct < 0 ? -1 : 0);

    elMetricRaw.textContent = fmtSignedPct(rawBalancePct, 1);
    setValueClass(elMetricRaw, rawBalancePct);
    elMetricRawSub.textContent =
      state.activeCashflows.length > 0
        ? `Includes ${fmtCompactCurrency(netFlow)} net cashflows`
        : "Same as real gain (no cashflows)";
  }

  function renderChart() {
    const series = state.twr.series;
    const isAll3 = state.selectedBench === "ALL3";
    const activeSyms = isAll3 ? BENCH_SYMBOLS : [state.selectedBench];

    const W = 900;
    const H = 300;
    const padL = 52;
    const padR = 16;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = [0];
    for (let i = 0; i < series.length; i++) {
      allVals.push(series[i].twrPct);
      for (const s of activeSyms) {
        const arr = state.allBenchSeries[s] || [];
        if (Number.isFinite(arr[i])) allVals.push(arr[i]);
      }
    }
    let yMin = Math.min(...allVals);
    let yMax = Math.max(...allVals);
    const span = Math.max(4, yMax - yMin);
    yMin -= span * 0.1;
    yMax += span * 0.12;

    const xOf = (i) =>
      series.length <= 1 ? padL : padL + (i / (series.length - 1)) * plotW;
    const yOf = (v) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

    const isLight = getResolvedTheme() === "light";
    const gridCol = isLight ? "#E2E8F0" : "#1E293B";
    const zeroCol = isLight ? "#CBD5E1" : "#334155";
    const axisInk = isLight ? "#64748B" : "#64748B";
    const dotStroke = isLight ? "#FFFFFF" : "#080B10";
    const portStroke = isLight ? "#059669" : "#10B981";

    const ticks = 4;
    let gridSvg = "";
    for (let t = 0; t <= ticks; t++) {
      const val = yMin + (t / ticks) * (yMax - yMin);
      const y = yOf(val);
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-dasharray="3 4" />`;
      gridSvg += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${axisInk}" font-size="11" font-family="SF Mono, monospace">${val >= 0 ? "+" : ""}${val.toFixed(0)}%</text>`;
    }

    const yZero = yOf(0);
    if (yZero >= padT && yZero <= H - padB) {
      gridSvg += `<line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${W - padR}" y2="${yZero.toFixed(1)}" stroke="${zeroCol}" stroke-width="1.2" />`;
    }

    const xCount = Math.min(5, series.length);
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (series.length - 1));
      const x = xOf(idx);
      const anchor = k === 0 ? "start" : k === xCount - 1 ? "end" : "middle";
      gridSvg += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" fill="${axisInk}" font-size="11" font-family="SF Mono, monospace">${series[idx].date}</text>`;
    }

    const portPts = series.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.twrPct).toFixed(1)}`);
    const portLine = `M ${portPts.join(" L ")}`;
    const areaBaseY = Math.min(H - padB, Math.max(padT, yZero));
    const portArea = `${portLine} L ${xOf(series.length - 1).toFixed(1)},${areaBaseY.toFixed(1)} L ${xOf(0).toFixed(1)},${areaBaseY.toFixed(1)} Z`;

    let benchPathsSvg = "";
    for (const s of activeSyms) {
      const arr = state.allBenchSeries[s] || [];
      const pts = series.map((_, i) => `${xOf(i).toFixed(1)},${yOf(arr[i] || 0).toFixed(1)}`);
      const color = BENCH_COLORS[s] || "#38BDF8";
      benchPathsSvg += `<path d="M ${pts.join(" L ")}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 4" opacity="0.9" />`;
    }

    let cfMarkers = "";
    for (let i = 1; i < series.length; i++) {
      if (Math.abs(series[i].cf) > 1e-9) {
        const cx = xOf(i).toFixed(1);
        const cy = yOf(series[i].twrPct).toFixed(1);
        const col = series[i].cf > 0 ? "#F59E0B" : "#F43F5E";
        cfMarkers += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${col}" stroke="${dotStroke}" stroke-width="1.5" />`;
      }
    }

    const hoverBenchDots = activeSyms
      .map(
        (s) =>
          `<circle id="hover-dot-${s}" cx="0" cy="0" r="4.5" fill="${BENCH_COLORS[s]}" stroke="${dotStroke}" stroke-width="2" opacity="0" />`
      )
      .join("");

    elChartSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    elChartSvg.innerHTML = `
      <defs>
        <linearGradient id="portGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${portStroke}" stop-opacity="0.22" />
          <stop offset="100%" stop-color="${portStroke}" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridSvg}
      <path d="${portArea}" fill="url(#portGrad)" />
      ${benchPathsSvg}
      <path d="${portLine}" fill="none" stroke="${portStroke}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" />
      ${cfMarkers}
      <line id="hover-line" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="#94A3B8" stroke-width="1" stroke-dasharray="3 3" opacity="0" />
      <circle id="hover-dot-port" cx="0" cy="0" r="5" fill="${portStroke}" stroke="${dotStroke}" stroke-width="2" opacity="0" />
      ${hoverBenchDots}
      <rect id="hover-capture" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair" />
    `;

    const capture = document.getElementById("hover-capture");
    const hLine = document.getElementById("hover-line");
    const hDotP = document.getElementById("hover-dot-port");

    function onMove(ev) {
      const rect = elChartSvg.getBoundingClientRect();
      const relX = ((ev.clientX - rect.left) / rect.width) * W;
      const clamped = Math.max(padL, Math.min(W - padR, relX));
      const frac = (clamped - padL) / plotW;
      const idx = Math.max(0, Math.min(series.length - 1, Math.round(frac * (series.length - 1))));

      const pt = series[idx];
      const cx = xOf(idx);
      const cyP = yOf(pt.twrPct);

      hLine.setAttribute("x1", cx.toFixed(1));
      hLine.setAttribute("x2", cx.toFixed(1));
      hLine.setAttribute("opacity", "0.8");
      hDotP.setAttribute("cx", cx.toFixed(1));
      hDotP.setAttribute("cy", cyP.toFixed(1));
      hDotP.setAttribute("opacity", "1");

      let benchRowsHtml = "";
      for (const s of activeSyms) {
        const arr = state.allBenchSeries[s] || [];
        const bVal = arr[idx] || 0;
        const dotEl = document.getElementById(`hover-dot-${s}`);
        if (dotEl) {
          dotEl.setAttribute("cx", cx.toFixed(1));
          dotEl.setAttribute("cy", yOf(bVal).toFixed(1));
          dotEl.setAttribute("opacity", "1");
        }
        benchRowsHtml += `<div class="tt-row"><span style="color:${BENCH_COLORS[s]}">${s}</span><span>${fmtSignedPct(bVal, 1)}</span></div>`;
      }

      if (!isAll3) {
        const bVal = (state.allBenchSeries[activeSyms[0]] || [])[idx] || 0;
        benchRowsHtml += `<div class="tt-row"><span style="color:#94A3B8">Difference</span><span>${fmtSignedPct(pt.twrPct - bVal, 1)}</span></div>`;
      }

      const cfLine =
        Math.abs(pt.cf) > 1e-9
          ? `<div class="tt-row"><span style="color:#F59E0B">${pt.cf > 0 ? "Deposit" : "Withdrawal"}</span><span>${fmtCurrency(pt.cf)}</span></div>`
          : "";
      elChartTooltip.innerHTML = `
        <div class="tt-date">${pt.date}</div>
        <div class="tt-row"><span style="color:#10B981">Your Portfolio</span><span>${fmtSignedPct(pt.twrPct, 1)}</span></div>
        ${benchRowsHtml}
        ${cfLine}
      `;
      elChartTooltip.classList.add("show");

      const pxX = (cx / W) * rect.width;
      const leftPos = pxX > rect.width * 0.65 ? pxX - 210 : pxX + 14;
      elChartTooltip.style.left = `${Math.max(8, leftPos)}px`;
      elChartTooltip.style.top = "10px";
    }

    function onLeave() {
      hLine.setAttribute("opacity", "0");
      hDotP.setAttribute("opacity", "0");
      for (const s of activeSyms) {
        const dotEl = document.getElementById(`hover-dot-${s}`);
        if (dotEl) dotEl.setAttribute("opacity", "0");
      }
      elChartTooltip.classList.remove("show");
    }

    capture.addEventListener("mousemove", onMove);
    capture.addEventListener("mouseleave", onLeave);
  }

  function renderAuditTable() {
    const flows = state.activeCashflows || [];
    elAuditCount.textContent = `${flows.length} deposit/withdrawal${flows.length === 1 ? "" : "s"}`;

    if (flows.length === 0) {
      elAuditBody.innerHTML = `<tr><td colspan="4" style="color:#64748B">No deposits or withdrawals in this date range.</td></tr>`;
      return;
    }
    elAuditBody.innerHTML = flows
      .map((f) => {
        const cls = f.amount >= 0 ? "pos" : "neg";
        const kind = f.amount >= 0 ? "Deposit" : "Withdrawal";
        return `<tr>
          <td>${f.date}</td>
          <td>${kind}</td>
          <td>${(f.note || "").replace(/</g, "&lt;")}</td>
          <td class="num ${cls}">${fmtCurrency(f.amount)}</td>
        </tr>`;
      })
      .join("");
  }

  /**
   * Export 1200x675 Privacy Share Card (PNG) with STRICTLY percentage-only metrics
   * and ZERO dollar amounts ($).
   */
  function exportPrivacyShareCard() {
    if (!state.twr) return;
    const twr = state.twr;
    const isAll3 = state.selectedBench === "ALL3";
    const activeSyms = isAll3 ? BENCH_SYMBOLS : [state.selectedBench];
    const sym = isAll3 ? "SPY" : state.selectedBench;
    const bench = state.benchSeries;
    const benchEnd = bench.length > 0 ? bench[bench.length - 1] : 0;
    const pmeEdge =
      state.pme && Number.isFinite(state.pme.wealthEdgePct)
        ? state.pme.wealthEdgePct
        : twr.totalTwrPct - benchEnd;

    const canvas = document.createElement("canvas");
    const W = 1200;
    const H = 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const isLight = getResolvedTheme() === "light";
    const bgCol = isLight ? "#FFFFFF" : "#080B10";
    const borderCol = isLight ? "#E2E8F0" : "#1E293B";
    const inkCol = isLight ? "#0F172A" : "#F8FAFC";
    const mutedCol = isLight ? "#475569" : "#94A3B8";
    const dimCol = "#64748B";
    const greenCol = isLight ? "#059669" : "#10B981";
    const redCol = isLight ? "#E11D48" : "#F43F5E";

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = greenCol;
    ctx.fillRect(56, 56, 10, 28);
    ctx.fillStyle = inkCol;
    ctx.font = "700 22px -apple-system, Inter, sans-serif";
    ctx.fillText(
      isAll3 ? "OPEN-TWR  ·  YOUR REAL GAIN VS SPY / QQQ / VTI" : `OPEN-TWR  ·  YOUR REAL GAIN VS ${sym}`,
      78,
      78
    );

    ctx.fillStyle = dimCol;
    ctx.font = "600 16px SF Mono, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${twr.startDate}  →  ${twr.endDate}`, W - 56, 76);
    ctx.textAlign = "left";

    ctx.fillStyle = twr.totalTwrPct >= 0 ? greenCol : redCol;
    ctx.font = "800 68px SF Mono, Menlo, monospace";
    ctx.fillText(fmtSignedPct(twr.totalTwrPct, 1), 56, 168);

    let stats;
    if (isAll3 && state.all3Extremes && state.all3Extremes.best) {
      const { best, worst } = state.all3Extremes;
      stats = [
        { label: `BEST VS ${best.symbol}`, val: fmtSignedPct(best.edgePct, 1), col: best.edgePct >= 0 ? greenCol : redCol },
        { label: `TOUGHEST VS ${worst.symbol}`, val: fmtSignedPct(worst.edgePct, 1), col: worst.edgePct >= 0 ? greenCol : redCol },
        { label: "WORST DROP", val: fmtSignedPct(twr.maxDrawdownPct, 1), col: redCol },
      ];
    } else {
      stats = [
        { label: `VS SAME DEPOSITS IN ${sym}`, val: fmtSignedPct(pmeEdge, 1), col: pmeEdge >= 0 ? greenCol : redCol },
        { label: "YEARLY PACE (CAGR)", val: fmtSignedPct(twr.cagrPct, 1), col: inkCol },
        { label: "WORST DROP", val: fmtSignedPct(twr.maxDrawdownPct, 1), col: redCol },
      ];
    }
    let sx = 500;
    for (const st of stats) {
      ctx.fillStyle = dimCol;
      ctx.font = "600 12.5px SF Mono, Menlo, monospace";
      ctx.fillText(st.label, sx, 124);
      ctx.fillStyle = st.col;
      ctx.font = "700 28px SF Mono, Menlo, monospace";
      ctx.fillText(st.val, sx, 162);
      sx += 225;
    }

    const pL = 72;
    const pR = W - 64;
    const pT = 220;
    const pB = 575;
    const pW = pR - pL;
    const pH = pB - pT;

    const series = twr.series;
    const allV = [0];
    for (let i = 0; i < series.length; i++) {
      allV.push(series[i].twrPct);
      for (const s of activeSyms) {
        const arr = state.allBenchSeries[s] || [];
        if (Number.isFinite(arr[i])) allV.push(arr[i]);
      }
    }
    let yMin = Math.min(...allV);
    let yMax = Math.max(...allV);
    const sp = Math.max(4, yMax - yMin);
    yMin -= sp * 0.1;
    yMax += sp * 0.12;

    const xOf = (i) => pL + (i / Math.max(1, series.length - 1)) * pW;
    const yOf = (v) => pT + ((yMax - v) / (yMax - yMin)) * pH;

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1;
    for (let t = 0; t <= 4; t++) {
      const v = yMin + (t / 4) * (yMax - yMin);
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(pL, y);
      ctx.lineTo(pR, y);
      ctx.stroke();
      ctx.fillStyle = dimCol;
      ctx.font = "500 13px SF Mono, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${v >= 0 ? "+" : ""}${v.toFixed(0)}%`, pL - 10, y + 4);
    }
    ctx.textAlign = "left";

    for (const s of activeSyms) {
      const arr = state.allBenchSeries[s] || [];
      ctx.save();
      ctx.strokeStyle = BENCH_COLORS[s] || "#38BDF8";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      for (let i = 0; i < series.length; i++) {
        const x = xOf(i);
        const y = yOf(arr[i] || 0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = greenCol;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const x = xOf(i);
      const y = yOf(series[i].twrPct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = greenCol;
    ctx.fillRect(56, 616, 16, 4);
    ctx.fillStyle = inkCol;
    ctx.font = "600 14px SF Mono, Menlo, monospace";
    ctx.fillText(`Portfolio (${fmtSignedPct(twr.totalTwrPct, 1)})`, 78, 623);

    let lx = 290;
    for (const s of activeSyms) {
      const arr = state.allBenchSeries[s] || [];
      const bVal = arr.length > 0 ? arr[arr.length - 1] : 0;
      ctx.fillStyle = BENCH_COLORS[s] || "#38BDF8";
      ctx.fillRect(lx, 616, 14, 4);
      ctx.fillStyle = mutedCol;
      ctx.fillText(`${s} (${fmtSignedPct(bVal, 1)})`, lx + 20, 623);
      lx += 155;
    }

    ctx.fillStyle = dimCol;
    ctx.font = "500 13.5px -apple-system, Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("No Dollar Amounts Shown · Calculated Locally", W - 56, 623);

    const link = document.createElement("a");
    link.download = `open-twr-${twr.startDate}-to-${twr.endDate}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function downloadTemplateCsv() {
    const blob = new Blob([Parsers.TEMPLATE_CSV + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "open-twr-template.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      guideModal.classList.remove("open");
      processCsvText(String(reader.result || ""), file.name, false);
    };
    reader.onerror = () => {
      showError("Could not read file on your device.");
    };
    reader.readAsText(file);
  }

  function addManualRow(dateVal = "", navVal = "", cfVal = "0") {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input class="manual-input m-date" type="date" value="${dateVal}" /></td>
      <td><input class="manual-input m-nav" type="number" step="any" min="0" placeholder="25000" value="${navVal}" /></td>
      <td><input class="manual-input m-cf" type="number" step="any" placeholder="0" value="${cfVal}" /></td>
      <td><button class="row-del-btn" type="button" title="Remove row">×</button></td>
    `;
    tr.querySelector(".row-del-btn").addEventListener("click", () => {
      if (manualRowsBody.children.length > 2) {
        tr.remove();
      }
    });
    manualRowsBody.appendChild(tr);
  }

  function seedManualRows() {
    manualRowsBody.innerHTML = "";
    addManualRow("2026-01-02", "20000", "0");
    addManualRow("2026-06-01", "26500", "5000");
    addManualRow("2026-12-18", "29200", "0");
  }

  function submitManualInput() {
    manualErr.textContent = "";
    const rows = Array.from(manualRowsBody.querySelectorAll("tr"));
    const lines = ["date,nav,cashflow"];
    let validCount = 0;

    for (const tr of rows) {
      const d = (tr.querySelector(".m-date").value || "").trim();
      const nav = Number(tr.querySelector(".m-nav").value);
      const cfRaw = tr.querySelector(".m-cf").value;
      const cf = cfRaw === "" ? 0 : Number(cfRaw);
      if (!d && !tr.querySelector(".m-nav").value) continue;
      if (!d || !Number.isFinite(nav) || nav <= 0 || !Number.isFinite(cf)) {
        manualErr.textContent = "Please fill a valid date and positive Account Total ($) on every row.";
        return;
      }
      lines.push(`${d},${nav},${cf}`);
      validCount++;
    }

    if (validCount < 2) {
      manualErr.textContent = "Please enter at least 2 dates to calculate your return.";
      return;
    }

    guideModal.classList.remove("open");
    processCsvText(lines.join("\n"), "Manual Entry", false);
  }

  function bindEvents() {
    const openModal = (mode = "upload") => {
      guideModal.classList.add("open");
      document.querySelectorAll(".modal-mode-btn").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-mode") === mode);
      });
      document.querySelectorAll(".modal-section").forEach((s) => {
        s.classList.toggle("active", s.id === `modal-sec-${mode}`);
      });
    };
    const closeModal = () => guideModal.classList.remove("open");

    btnOpenInput.addEventListener("click", () => openModal("upload"));
    btnCloseGuide.addEventListener("click", closeModal);
    guideModal.addEventListener("click", (e) => {
      if (e.target === guideModal) closeModal();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });

    document.querySelectorAll(".modal-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        openModal(btn.getAttribute("data-mode") || "upload");
      });
    });

    btnPickModal.addEventListener("click", (e) => {
      e.stopPropagation();
      csvInput.click();
    });
    modalDropzone.addEventListener("click", () => csvInput.click());

    btnAddRow.addEventListener("click", () => addManualRow("", "", "0"));
    btnRunManual.addEventListener("click", submitManualInput);

    btnTemplate.addEventListener("click", downloadTemplateCsv);
    btnShareCard.addEventListener("click", exportPrivacyShareCard);
    btnResetDemo.addEventListener("click", () => {
      processCsvText(Parsers.DEMO_CSV, "3-Year Sample", true);
    });

    csvInput.addEventListener("change", () => {
      if (csvInput.files && csvInput.files[0]) {
        handleFile(csvInput.files[0]);
        csvInput.value = "";
      }
    });

    // Full-window drag-and-drop
    let dragDepth = 0;
    window.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragDepth++;
      dropOverlay.classList.add("active");
    });
    window.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    window.addEventListener("dragleave", (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOverlay.classList.remove("active");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropOverlay.classList.remove("active");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    // Benchmark pills
    document.querySelectorAll(".bench-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".bench-pill").forEach((b) => b.classList.remove("active-sky"));
        btn.classList.add("active-sky");
        state.selectedBench = btn.getAttribute("data-bench") || "SPY";
        recomputeBenchmarkAndRender();
      });
    });

    // Date range presets
    document.querySelectorAll(".range-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        setRangePreset(btn.getAttribute("data-range") || "ALL");
      });
    });

    const onCustomDateChange = () => {
      if (!state.parsed) return;
      document.querySelectorAll(".range-pill").forEach((b) => b.classList.remove("active-emerald"));
      state.rangePreset = "CUSTOM";
      state.rangeStart = elRangeStart.value || state.minDate;
      state.rangeEnd = elRangeEnd.value || state.maxDate;
      applyDateRangeAndRender();
    };
    elRangeStart.addEventListener("change", onCustomDateChange);
    elRangeEnd.addEventListener("change", onCustomDateChange);

    document.querySelectorAll(".guide-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.getAttribute("data-guide");
        document.querySelectorAll(".guide-tab").forEach((t) => t.classList.remove("active"));
        document.querySelectorAll(".guide-panel").forEach((p) => p.classList.remove("active"));
        tab.classList.add("active");
        const panel = document.getElementById(`guide-${target}`);
        if (panel) panel.classList.add("active");
      });
    });
  }

  async function init() {
    initTheme();
    seedManualRows();
    bindEvents();
    await loadBenchmarks();
    processCsvText(Parsers.DEMO_CSV, "3-Year Sample", true);
  }

  init();
})();
