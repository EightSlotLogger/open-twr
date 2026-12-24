/**
 * Automated unit tests for Open-TWR financial math engine & broker CSV parsers.
 * Run with macOS built-in JavaScriptCore:
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/test_engine_and_parsers.js
 */

if (typeof load === "function") {
  load("js/engine.js");
  load("js/parsers.js");
}

const Engine = globalThis.OpenTwrEngine;
const Parsers = globalThis.OpenTwrParsers;

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print("[FAIL] " + msg);
    throw new Error("Assertion failed: " + msg);
  }
}

function assertClose(actual, expected, tol, msg) {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tol) {
    failed++;
    print(`[FAIL] ${msg}: actual=${actual}, expected=${expected}, tol=${tol}`);
    throw new Error("assertClose failed: " + msg);
  }
}

function test(name, fn) {
  try {
    fn();
    passed++;
    print("[PASS] " + name);
  } catch (err) {
    failed++;
    print("[ERROR] " + name + ": " + err);
  }
}

test("TWR: zero cashflow pure return & drawdown", () => {
  const vals = [
    { date: "2025-01-01", nav: 10000 },
    { date: "2025-04-01", nav: 12000 },
    { date: "2025-07-01", nav: 9600 }, // -20% from peak 12000
    { date: "2026-01-01", nav: 12500 },
  ];
  const res = Engine.computeTwrSeries(vals, []);
  assertClose(res.totalTwrPct, 25.0, 1e-6, "totalTwrPct");
  assertClose(res.cagrPct, 25.0, 1e-3, "cagrPct over 365 days");
  assertClose(res.maxDrawdownPct, -20.0, 1e-6, "maxDrawdownPct");
});

test("TWR: +$7,000 IRA deposit causes ZERO return distortion", () => {
  const vals = [
    { date: "2025-01-02", nav: 10000 },
    { date: "2025-01-03", nav: 17000 }, // pure +$7,000 deposit, 0% market move
    { date: "2025-06-03", nav: 18700 }, // +10% real market gain
  ];
  const cfs = [{ date: "2025-01-03", amount: 7000 }];
  const res = Engine.computeTwrSeries(vals, cfs);
  assertClose(res.series[1].twrPct, 0.0, 1e-9, "deposit day twrPct must be 0%");
  assertClose(res.totalTwrPct, 10.0, 1e-6, "totalTwrPct must be +10%");
});

test("TWR: -$3,000 withdrawal causes ZERO false crash", () => {
  const vals = [
    { date: "2025-01-02", nav: 20000 },
    { date: "2025-02-02", nav: 17000 }, // -$3,000 withdrawal, 0% market move
    { date: "2025-03-02", nav: 18700 }, // +10% gain on remaining $17k
  ];
  const cfs = [{ date: "2025-02-02", amount: -3000 }];
  const res = Engine.computeTwrSeries(vals, cfs);
  assertClose(res.series[1].twrPct, 0.0, 1e-9, "withdrawal day twrPct must be 0%");
  assertClose(res.totalTwrPct, 10.0, 1e-6, "totalTwrPct after withdrawal");
  assertClose(res.maxDrawdownPct, 0.0, 1e-9, "no false drawdown from withdrawal");
});

test("XIRR: exact 1-year +100% doubling & mid-year deposit", () => {
  const x1 = Engine.computeXirrPct("2025-01-01", 10000, [], "2026-01-01", 20000);
  assertClose(x1, 100.0, 1e-3, "1-year doubling XIRR");

  // Invest $10k on Jan 1, +$10k on Jul 2 (~0.5yr), end with $23,100 -> ~+20.6% XIRR
  const x2 = Engine.computeXirrPct(
    "2025-01-01",
    10000,
    [{ date: "2025-07-02", amount: 10000 }],
    "2026-01-01",
    23100
  );
  assert(Number.isFinite(x2) && x2 > 18 && x2 < 24, "mid-year deposit XIRR reasonable");
});

test("Benchmark alignment & PME simulation", () => {
  const bDates = ["2025-01-02", "2025-06-02", "2025-12-31"];
  const bCloses = [500, 550, 600]; // +10%, +20%
  const aligned = Engine.alignBenchmarkSeries(["2025-01-02", "2025-06-05", "2025-12-31"], bDates, bCloses);
  assertClose(aligned[0], 0.0, 1e-9, "aligned[0]");
  assertClose(aligned[1], 10.0, 1e-6, "aligned[1] uses on-or-before price");
  assertClose(aligned[2], 20.0, 1e-6, "aligned[2]");

  const pme = Engine.computePmeSummary(
    "2025-01-02",
    10000,
    [{ date: "2025-06-02", amount: 5500 }], // buys 10 shares at 550 -> total 30 shares * 600 = 18000
    "2025-12-31",
    bDates,
    bCloses,
    19800 // Portfolio ended at 19800 vs PME 18000 -> +10.0% wealth edge
  );
  assertClose(pme.endingMultiple, 18000 / 15500, 1e-6, "PME endingMultiple");
  assertClose(pme.wealthEdgePct, 10.0, 1e-6, "PME wealthEdgePct (+10% ahead of same-cashflow ETF)");
  assert(Number.isFinite(pme.pmeXirrPct) && pme.pmeXirrPct > 15, "PME XIRR positive");
});

test("Parsers: DEMO_CSV and TEMPLATE_CSV parse cleanly", () => {
  const demo = Parsers.parseBrokerCsv(Parsers.DEMO_CSV);
  assert(demo.valuations.length === 36, "demo has 36 valuation rows");
  assert(demo.cashflows.length === 3, "demo has 3 external cashflows (+7k, -3k, +7k)");
  const twr = Engine.computeTwrSeries(demo.valuations, demo.cashflows);
  assert(twr.totalTwrPct > 100 && twr.totalTwrPct < 200, "demo TWR in realistic band");

  const tpl = Parsers.parseBrokerCsv(Parsers.TEMPLATE_CSV);
  assert(tpl.valuations.length === 4, "template has 4 valuation rows");
  assert(tpl.cashflows.length === 1, "template has 1 cashflow");
});

test("Parsers: Fidelity CSV with preamble disclaimer", () => {
  const fidCsv = [
    "Brokerage Account History",
    "",
    "Run Date,Action,Symbol,Description,Amount ($),Cash Balance ($)",
    "01/02/2025,YOU BOUGHT SPY,SPY,SPDR S&P 500,-1000.00,15000.00",
    "02/03/2025,Electronic Funds Transfer Received (Cash),,CONTRIBUTION,7000.00,22500.00",
    "03/03/2025,DIVIDEND RECEIVED,SPY,DIVIDEND,45.12,23100.00",
    "",
    "The data and information in this spreadsheet is provided to you solely for your use.",
  ].join("\n");
  const parsed = Parsers.parseBrokerCsv(fidCsv);
  assert(parsed.broker === "Fidelity", "detected Fidelity");
  assert(parsed.valuations.length === 3, "3 balances");
  assert(parsed.cashflows.length === 1 && parsed.cashflows[0].amount === 7000, "detected $7k EFT deposit");
});

test("Parsers: Charles Schwab CSV", () => {
  const schwabCsv = [
    '"Transactions for account XXXX-1234"',
    '"Date","Action","Symbol","Description","Quantity","Price","Fees & Comm","Amount","Balance"',
    '"01/02/2025","Buy","QQQ","INVESCO QQQ","10","$500.00","$0.00","-$5,000.00","$20,000.00"',
    '"02/01/2025","MoneyLink Transfer","","ACH DEPOSIT","","","","$5,000.00","$26,000.00"',
    '"03/01/2025","Reinvest Dividend","QQQ","DIVIDEND","","","","$35.00","$27,300.00"',
  ].join("\n");
  const parsed = Parsers.parseBrokerCsv(schwabCsv);
  assert(parsed.broker === "Charles Schwab", "detected Schwab");
  assert(parsed.valuations.length === 3, "3 balances");
  assert(parsed.cashflows.length === 1 && parsed.cashflows[0].amount === 5000, "detected MoneyLink deposit");
});

test("Parsers: IBKR Activity Statement multi-section CSV", () => {
  const ibkrCsv = [
    "Statement,Header,Field Name,Field Value",
    "Statement,Data,Title,Activity Statement",
    "Net Asset Value,Header,Date,Total",
    "Net Asset Value,Data,2025-01-02,50000.00",
    "Net Asset Value,Data,2025-02-03,61000.00",
    "Net Asset Value,Data,2025-03-03,64050.00",
    "Deposits & Withdrawals,Header,Currency,Settle Date,Description,Amount",
    "Deposits & Withdrawals,Data,USD,2025-02-03,Electronic Fund Transfer,10000.00",
  ].join("\n");
  const parsed = Parsers.parseBrokerCsv(ibkrCsv);
  assert(parsed.broker === "Interactive Brokers (IBKR)", "detected IBKR");
  assert(parsed.valuations.length === 3, "3 IBKR NAVs");
  assert(parsed.cashflows.length === 1 && parsed.cashflows[0].amount === 10000, "detected IBKR deposit");
  const twr = Engine.computeTwrSeries(parsed.valuations, parsed.cashflows);
  // Jan->Feb: (61000 - 10000)/50000 - 1 = +2%; Feb->Mar: 64050/61000 - 1 = +5%; total = 1.02*1.05 - 1 = +7.1%
  assertClose(twr.totalTwrPct, 7.1, 1e-6, "IBKR TWR exact chain-link");
});

test("Date range slicing: YTD re-anchors start to 0% and excludes prior cashflows", () => {
  const demo = Parsers.parseBrokerCsv(Parsers.DEMO_CSV);
  const sliced = Engine.sliceDataByDateRange(
    demo.valuations,
    demo.cashflows,
    "2026-01-01",
    "2026-12-31"
  );
  assert(sliced.error === null, "no slice error");
  assert(sliced.valuations[0].date === "2026-01-02", "starts on 2026-01-02");
  // Cashflow on 2026-01-02 is already baked into 2026-01-02 starting NAV, so activeCashflows must exclude it
  assert(sliced.cashflows.length === 0, "excludes cashflow on/before starting snapshot");
  const twr = Engine.computeTwrSeries(sliced.valuations, sliced.cashflows);
  assertClose(twr.series[0].twrPct, 0.0, 1e-9, "re-anchored at 0%");
  // 2026-01-02 NAV=60850 -> 2026-12-18 NAV=78450 => +28.9236%
  assertClose(twr.totalTwrPct, (78450 / 60850 - 1) * 100, 1e-4, "YTD 2026 exact return");

  const tooShort = Engine.sliceDataByDateRange(
    demo.valuations,
    demo.cashflows,
    "2026-12-18",
    "2026-12-31"
  );
  assert(typeof tooShort.error === "string", "returns friendly error for <2 points");
});

test("Multi-ETF extremes: monotonic meaning across all-winning, mixed, and all-losing", () => {
  // All winning
  const win = Engine.computeMultiBenchExtremes([
    { symbol: "SPY", edgePct: 28.0 },
    { symbol: "QQQ", edgePct: 14.0 },
    { symbol: "VTI", edgePct: 32.0 },
  ]);
  assert(win.best.symbol === "VTI" && win.worst.symbol === "QQQ", "all-winning: VTI best, QQQ closest");

  // Mixed (some positive, some negative)
  const mixed = Engine.computeMultiBenchExtremes([
    { symbol: "SPY", edgePct: 4.0 },
    { symbol: "QQQ", edgePct: -12.0 },
    { symbol: "VTI", edgePct: 8.0 },
  ]);
  assert(mixed.best.symbol === "VTI" && mixed.worst.symbol === "QQQ", "mixed: VTI best (+8), QQQ worst (-12)");

  // All losing (negative edges)
  const lose = Engine.computeMultiBenchExtremes([
    { symbol: "SPY", edgePct: -8.0 },
    { symbol: "QQQ", edgePct: -22.0 },
    { symbol: "VTI", edgePct: -5.0 },
  ]);
  assert(lose.best.symbol === "VTI" && lose.worst.symbol === "QQQ", "all-losing: VTI closest (-5), QQQ farthest (-22)");
});

test("Parsers: malformed CSV throws clear error", () => {
  let threw = false;
  try {
    Parsers.parseBrokerCsv("hello,world\nfoo,bar");
  } catch (e) {
    threw = true;
  }
  assert(threw, "malformed CSV should throw");
});

print(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
