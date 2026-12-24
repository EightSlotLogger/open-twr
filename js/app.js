/**
 * Open-TWR Application Controller, Interactive SVG Chart & Privacy PNG Share Card Exporter.
 * Zero external dependencies. 100% browser-local execution.
 */

(function () {
  "use strict";

  const Engine = window.OpenTwrEngine;
  const Parsers = window.OpenTwrParsers;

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
    sourceLabel: "",
  };

  // DOM Elements
  const dropOverlay = document.getElementById("drop-overlay");
  const csvInput = document.getElementById("csv-input");
  const btnUploadTop = document.getElementById("btn-upload-top");
  const btnOpenGuide = document.getElementById("btn-open-guide");
  const btnCloseGuide = document.getElementById("btn-close-guide");
  const guideModal = document.getElementById("guide-modal");
  const btnTemplate = document.getElementById("btn-template");
  const btnResetDemo = document.getElementById("btn-reset-demo");
  const btnShareCard = document.getElementById("btn-share-card");

  const elModeStrip = document.getElementById("mode-strip");
  const elModeBadge = document.getElementById("mode-badge");
  const elModeDesc = document.getElementById("mode-desc");
  const elRangeStart = document.getElementById("range-start");
  const elRangeEnd = document.getElementById("range-end");
  const errorBox = document.getElementById("error-box");
  const warnBox = document.getElementById("warn-box");

  const elHeroTwr = document.getElementById("hero-twr");
  const elHeroEdgeLabel = document.getElementById("hero-edge-label");
  const elHeroEdge = document.getElementById("hero-edge");
  const elHeroEdgeSub = document.getElementById("hero-edge-sub");
  const elHeroNaive = document.getElementById("hero-naive");
  const elHeroNaiveSub = document.getElementById("hero-naive-sub");
  const elHeroMeta = document.getElementById("hero-meta");
  const elMetricCagr = document.getElementById("metric-cagr");
  const elMetricXirr = document.getElementById("metric-xirr");
  const elMetricDd = document.getElementById("metric-dd");
  const elMetricPme = document.getElementById("metric-pme");
  const elMetricPmeSub = document.getElementById("metric-pme-sub");

  const elLegendPort = document.getElementById("legend-port");
  const elLegendBench = document.getElementById("legend-bench");
  const elChartSvg = document.getElementById("chart-svg");
  const elChartTooltip = document.getElementById("chart-tooltip");
  const elAuditCount = document.getElementById("audit-count");
  const elAuditBody = document.getElementById("audit-table-body");
  const elBenchUpdated = document.getElementById("bench-updated");

  function fmtSignedPct(val, digits = 2) {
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
      elBenchUpdated.textContent = `SPY / QQQ / VTI closes through ${state.benchmarks.end_date}`;
    }
  }

  function subtractYearsIso(isoDate, years) {
    const parts = String(isoDate).split("-").map(Number);
    if (parts.length !== 3) return isoDate;
    const d = new Date(Date.UTC(parts[0] - years, parts[1] - 1, parts[2]));
    return d.toISOString().slice(0, 10);
  }

  function updateModeStrip() {
    if (state.isDemo) {
      elModeStrip.classList.add("is-demo");
      elModeBadge.textContent = "Sample Portfolio";
      elModeBadge.className = "mode-badge demo";
      elModeDesc.textContent =
        "3-Year Roth IRA Demo (+$7k annual deposits). Drag & drop your own CSV anywhere to replace.";
      btnResetDemo.style.display = "none";
    } else {
      elModeStrip.classList.remove("is-demo");
      elModeBadge.textContent = "Your Portfolio";
      elModeBadge.className = "mode-badge user";
      elModeDesc.textContent = `${state.sourceLabel} · Calculated 100% locally in browser RAM.`;
      btnResetDemo.style.display = "inline-flex";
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

      updateModeStrip();
      setRangePreset("ALL");
    } catch (err) {
      showError(err && err.message ? err.message : "Failed to parse CSV file.");
    }
  }

  function recomputeBenchmarkAndRender() {
    if (!state.twr) return;
    const sym = state.selectedBench;
    const dates = state.twr.series.map((p) => p.date);
    const benchDates = state.benchmarks ? state.benchmarks.dates : [];
    const benchCloses =
      state.benchmarks && state.benchmarks.closes ? state.benchmarks.closes[sym] : [];

    state.benchSeries = Engine.alignBenchmarkSeries(dates, benchDates, benchCloses);
    const firstPt = state.twr.series[0];
    const lastPt = state.twr.series[state.twr.series.length - 1];
    state.pme = Engine.computePmeSummary(
      firstPt.date,
      firstPt.nav,
      state.activeCashflows,
      lastPt.date,
      benchDates,
      benchCloses,
      lastPt.nav
    );

    renderMetrics();
    renderChart();
    renderAuditTable();
  }

  function renderMetrics() {
    const twr = state.twr;
    const sym = state.selectedBench;
    const benchEnd =
      state.benchSeries.length > 0 ? state.benchSeries[state.benchSeries.length - 1] : 0;
    const alphaPct = twr.totalTwrPct - benchEnd;

    const firstPt = twr.series[0];
    const lastPt = twr.series[twr.series.length - 1];
    const rawBalancePct = (lastPt.nav / firstPt.nav - 1.0) * 100.0;
    const netFlow = state.activeCashflows.reduce((acc, f) => acc + f.amount, 0);

    elHeroTwr.textContent = fmtSignedPct(twr.totalTwrPct);
    setValueClass(elHeroTwr, twr.totalTwrPct);

    elHeroEdgeLabel.textContent = `vs Same Cash in ${sym}`;
    if (state.pme && Number.isFinite(state.pme.wealthEdgePct)) {
      elHeroEdge.textContent = fmtSignedPct(state.pme.wealthEdgePct);
      setValueClass(elHeroEdge, state.pme.wealthEdgePct);
      elHeroEdgeSub.textContent =
        state.pme.wealthEdgePct >= 0
          ? `More ending wealth than buying ${sym}`
          : `Less ending wealth than buying ${sym}`;
    } else {
      elHeroEdge.textContent = "—";
      setValueClass(elHeroEdge, null);
      elHeroEdgeSub.textContent = `Requires ${sym} price overlap`;
    }

    elHeroNaive.textContent = fmtSignedPct(rawBalancePct);
    if (state.activeCashflows.length > 0 && Math.abs(rawBalancePct - twr.totalTwrPct) > 0.05) {
      elHeroNaive.classList.remove("no-strike");
      const dir = netFlow >= 0 ? "Inflated" : "Dragged";
      elHeroNaiveSub.textContent = `${dir} by ${fmtCompactCurrency(netFlow)} net cashflows`;
    } else {
      elHeroNaive.classList.add("no-strike");
      elHeroNaiveSub.textContent = "No deposits in this range";
    }

    const flowCount = state.activeCashflows.length;
    elHeroMeta.textContent = `${twr.startDate} → ${twr.endDate}  ·  vs ${sym}: ${fmtSignedPct(alphaPct)}  ·  ${flowCount} external cashflow${flowCount === 1 ? "" : "s"}`;

    elMetricCagr.textContent = fmtSignedPct(twr.cagrPct);
    setValueClass(elMetricCagr, twr.cagrPct);

    elMetricXirr.textContent = fmtSignedPct(state.xirrPct);
    setValueClass(elMetricXirr, state.xirrPct);

    elMetricDd.textContent = fmtSignedPct(twr.maxDrawdownPct);
    setValueClass(elMetricDd, twr.maxDrawdownPct < 0 ? -1 : 0);

    if (state.pme && Number.isFinite(state.pme.pmeXirrPct)) {
      elMetricPme.textContent = fmtSignedPct(state.pme.pmeXirrPct);
      setValueClass(elMetricPme, state.pme.pmeXirrPct);
      if (Number.isFinite(state.xirrPct)) {
        const diff = state.xirrPct - state.pme.pmeXirrPct;
        elMetricPmeSub.textContent = `Your XIRR ${diff >= 0 ? "+" : ""}${diff.toFixed(2)}%/yr vs ${sym}`;
      } else {
        elMetricPmeSub.textContent = `Same cashflows in ${sym}`;
      }
    } else {
      elMetricPme.textContent = "—";
      setValueClass(elMetricPme, null);
      elMetricPmeSub.textContent = `Requires ${sym} overlap`;
    }

    elLegendPort.textContent = `Portfolio TWR (${fmtSignedPct(twr.totalTwrPct)})`;
    elLegendBench.textContent = `${sym} Total Return (${fmtSignedPct(benchEnd)})`;
  }

  function renderChart() {
    const series = state.twr.series;
    const bench = state.benchSeries;
    const sym = state.selectedBench;

    const W = 980;
    const H = 320;
    const padL = 54;
    const padR = 18;
    const padT = 18;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = [0];
    for (let i = 0; i < series.length; i++) {
      allVals.push(series[i].twrPct);
      if (Number.isFinite(bench[i])) allVals.push(bench[i]);
    }
    let yMin = Math.min(...allVals);
    let yMax = Math.max(...allVals);
    const span = Math.max(4, yMax - yMin);
    yMin -= span * 0.1;
    yMax += span * 0.12;

    const xOf = (i) =>
      series.length <= 1 ? padL : padL + (i / (series.length - 1)) * plotW;
    const yOf = (v) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

    const ticks = 4;
    let gridSvg = "";
    for (let t = 0; t <= ticks; t++) {
      const val = yMin + (t / ticks) * (yMax - yMin);
      const y = yOf(val);
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#1E293B" stroke-dasharray="3 4" />`;
      gridSvg += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#64748B" font-size="11" font-family="SF Mono, monospace">${val >= 0 ? "+" : ""}${val.toFixed(0)}%</text>`;
    }

    const yZero = yOf(0);
    if (yZero >= padT && yZero <= H - padB) {
      gridSvg += `<line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${W - padR}" y2="${yZero.toFixed(1)}" stroke="#334155" stroke-width="1.2" />`;
    }

    const xCount = Math.min(6, series.length);
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (series.length - 1));
      const x = xOf(idx);
      const anchor = k === 0 ? "start" : k === xCount - 1 ? "end" : "middle";
      gridSvg += `<text x="${x.toFixed(1)}" y="${H - 9}" text-anchor="${anchor}" fill="#64748B" font-size="11" font-family="SF Mono, monospace">${series[idx].date}</text>`;
    }

    const portPts = series.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.twrPct).toFixed(1)}`);
    const benchPts = series.map((_, i) => `${xOf(i).toFixed(1)},${yOf(bench[i] || 0).toFixed(1)}`);
    const portLine = `M ${portPts.join(" L ")}`;
    const benchLine = `M ${benchPts.join(" L ")}`;
    const areaBaseY = Math.min(H - padB, Math.max(padT, yZero));
    const portArea = `${portLine} L ${xOf(series.length - 1).toFixed(1)},${areaBaseY.toFixed(1)} L ${xOf(0).toFixed(1)},${areaBaseY.toFixed(1)} Z`;

    let cfMarkers = "";
    for (let i = 1; i < series.length; i++) {
      if (Math.abs(series[i].cf) > 1e-9) {
        const cx = xOf(i).toFixed(1);
        const cy = yOf(series[i].twrPct).toFixed(1);
        const col = series[i].cf > 0 ? "#F59E0B" : "#F43F5E";
        cfMarkers += `<circle cx="${cx}" cy="${cy}" r="4" fill="${col}" stroke="#080B10" stroke-width="1.5" />`;
      }
    }

    elChartSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    elChartSvg.innerHTML = `
      <defs>
        <linearGradient id="portGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10B981" stop-opacity="0.26" />
          <stop offset="100%" stop-color="#10B981" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridSvg}
      <path d="${portArea}" fill="url(#portGrad)" />
      <path d="${benchLine}" fill="none" stroke="#38BDF8" stroke-width="2" stroke-dasharray="5 4" opacity="0.9" />
      <path d="${portLine}" fill="none" stroke="#10B981" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
      ${cfMarkers}
      <line id="hover-line" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="#94A3B8" stroke-width="1" stroke-dasharray="3 3" opacity="0" />
      <circle id="hover-dot-port" cx="0" cy="0" r="5" fill="#10B981" stroke="#080B10" stroke-width="2" opacity="0" />
      <circle id="hover-dot-bench" cx="0" cy="0" r="4.5" fill="#38BDF8" stroke="#080B10" stroke-width="2" opacity="0" />
      <rect id="hover-capture" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair" />
    `;

    const capture = document.getElementById("hover-capture");
    const hLine = document.getElementById("hover-line");
    const hDotP = document.getElementById("hover-dot-port");
    const hDotB = document.getElementById("hover-dot-bench");

    function onMove(ev) {
      const rect = elChartSvg.getBoundingClientRect();
      const relX = ((ev.clientX - rect.left) / rect.width) * W;
      const clamped = Math.max(padL, Math.min(W - padR, relX));
      const frac = (clamped - padL) / plotW;
      const idx = Math.max(0, Math.min(series.length - 1, Math.round(frac * (series.length - 1))));

      const pt = series[idx];
      const bVal = bench[idx] || 0;
      const cx = xOf(idx);
      const cyP = yOf(pt.twrPct);
      const cyB = yOf(bVal);

      hLine.setAttribute("x1", cx.toFixed(1));
      hLine.setAttribute("x2", cx.toFixed(1));
      hLine.setAttribute("opacity", "0.8");
      hDotP.setAttribute("cx", cx.toFixed(1));
      hDotP.setAttribute("cy", cyP.toFixed(1));
      hDotP.setAttribute("opacity", "1");
      hDotB.setAttribute("cx", cx.toFixed(1));
      hDotB.setAttribute("cy", cyB.toFixed(1));
      hDotB.setAttribute("opacity", "1");

      const cfLine =
        Math.abs(pt.cf) > 1e-9
          ? `<div class="tt-row"><span style="color:#F59E0B">Cashflow</span><span>${fmtCurrency(pt.cf)}</span></div>`
          : "";
      elChartTooltip.innerHTML = `
        <div class="tt-date">${pt.date}</div>
        <div class="tt-row"><span style="color:#10B981">Portfolio TWR</span><span>${fmtSignedPct(pt.twrPct)}</span></div>
        <div class="tt-row"><span style="color:#38BDF8">${sym}</span><span>${fmtSignedPct(bVal)}</span></div>
        <div class="tt-row"><span style="color:#94A3B8">Spread</span><span>${fmtSignedPct(pt.twrPct - bVal)}</span></div>
        ${cfLine}
      `;
      elChartTooltip.classList.add("show");

      const pxX = (cx / W) * rect.width;
      const leftPos = pxX > rect.width * 0.65 ? pxX - 208 : pxX + 14;
      elChartTooltip.style.left = `${Math.max(8, leftPos)}px`;
      elChartTooltip.style.top = "12px";
    }

    function onLeave() {
      hLine.setAttribute("opacity", "0");
      hDotP.setAttribute("opacity", "0");
      hDotB.setAttribute("opacity", "0");
      elChartTooltip.classList.remove("show");
    }

    capture.addEventListener("mousemove", onMove);
    capture.addEventListener("mouseleave", onLeave);
  }

  function renderAuditTable() {
    const flows = state.activeCashflows || [];
    const series = state.twr.series || [];
    elAuditCount.textContent = `${flows.length} cashflow${flows.length === 1 ? "" : "s"} · ${series.length} snapshots`;

    if (flows.length === 0) {
      elAuditBody.innerHTML = `<tr><td colspan="4" style="color:#64748B">No external deposits or withdrawals in this date range.</td></tr>`;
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
    const bench = state.benchSeries;
    const sym = state.selectedBench;
    const benchEnd = bench.length > 0 ? bench[bench.length - 1] : 0;
    const spread = twr.totalTwrPct - benchEnd;

    const canvas = document.createElement("canvas");
    const W = 1200;
    const H = 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#080B10";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = "#10B981";
    ctx.fillRect(56, 56, 10, 28);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "700 22px -apple-system, Inter, sans-serif";
    ctx.fillText("OPEN-TWR  ·  VERIFIED TIME-WEIGHTED RETURN", 78, 78);

    ctx.fillStyle = "#64748B";
    ctx.font = "600 16px SF Mono, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${twr.startDate}  →  ${twr.endDate}`, W - 56, 76);
    ctx.textAlign = "left";

    ctx.fillStyle = twr.totalTwrPct >= 0 ? "#10B981" : "#F43F5E";
    ctx.font = "800 68px SF Mono, Menlo, monospace";
    ctx.fillText(fmtSignedPct(twr.totalTwrPct), 56, 168);

    const pmeEdge = state.pme && Number.isFinite(state.pme.wealthEdgePct) ? state.pme.wealthEdgePct : spread;
    const stats = [
      { label: "ANNUALIZED CAGR", val: fmtSignedPct(twr.cagrPct), col: "#F8FAFC" },
      { label: `VS SAME CASH IN ${sym}`, val: fmtSignedPct(pmeEdge), col: pmeEdge >= 0 ? "#10B981" : "#F43F5E" },
      { label: "MAX DRAWDOWN", val: fmtSignedPct(twr.maxDrawdownPct), col: "#F43F5E" },
    ];
    let sx = 540;
    for (const st of stats) {
      ctx.fillStyle = "#64748B";
      ctx.font = "600 13px SF Mono, Menlo, monospace";
      ctx.fillText(st.label, sx, 124);
      ctx.fillStyle = st.col;
      ctx.font = "700 28px SF Mono, Menlo, monospace";
      ctx.fillText(st.val, sx, 162);
      sx += 210;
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
      if (Number.isFinite(bench[i])) allV.push(bench[i]);
    }
    let yMin = Math.min(...allV);
    let yMax = Math.max(...allV);
    const sp = Math.max(4, yMax - yMin);
    yMin -= sp * 0.1;
    yMax += sp * 0.12;

    const xOf = (i) => pL + (i / Math.max(1, series.length - 1)) * pW;
    const yOf = (v) => pT + ((yMax - v) / (yMax - yMin)) * pH;

    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 1;
    for (let t = 0; t <= 4; t++) {
      const v = yMin + (t / 4) * (yMax - yMin);
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(pL, y);
      ctx.lineTo(pR, y);
      ctx.stroke();
      ctx.fillStyle = "#64748B";
      ctx.font = "500 13px SF Mono, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${v >= 0 ? "+" : ""}${v.toFixed(0)}%`, pL - 10, y + 4);
    }
    ctx.textAlign = "left";

    ctx.save();
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const x = xOf(i);
      const y = yOf(bench[i] || 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const x = xOf(i);
      const y = yOf(series[i].twrPct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = "#10B981";
    ctx.fillRect(56, 616, 16, 4);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "600 15px SF Mono, Menlo, monospace";
    ctx.fillText(`Portfolio TWR (${fmtSignedPct(twr.totalTwrPct)})`, 80, 623);

    ctx.fillStyle = "#38BDF8";
    ctx.fillRect(340, 616, 16, 4);
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(`${sym} (${fmtSignedPct(benchEnd)})`, 364, 623);

    ctx.fillStyle = "#64748B";
    ctx.font = "500 14px -apple-system, Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("100% Local · Zero Dollar Amounts Shown · Not Financial Advice", W - 56, 623);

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
      processCsvText(String(reader.result || ""), file.name, false);
    };
    reader.onerror = () => {
      showError("Could not read file in browser.");
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    btnUploadTop.addEventListener("click", () => csvInput.click());
    btnTemplate.addEventListener("click", downloadTemplateCsv);
    btnShareCard.addEventListener("click", exportPrivacyShareCard);
    btnResetDemo.addEventListener("click", () => {
      processCsvText(Parsers.DEMO_CSV, "3Y Roth IRA Sample", true);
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

    // Guide Modal
    const openModal = () => guideModal.classList.add("open");
    const closeModal = () => guideModal.classList.remove("open");
    btnOpenGuide.addEventListener("click", openModal);
    btnCloseGuide.addEventListener("click", closeModal);
    guideModal.addEventListener("click", (e) => {
      if (e.target === guideModal) closeModal();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });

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
    bindEvents();
    await loadBenchmarks();
    // Auto-load 3Y Sample Portfolio immediately so the landing page has instant visual focus!
    processCsvText(Parsers.DEMO_CSV, "3Y Roth IRA Sample", true);
  }

  init();
})();
