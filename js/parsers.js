/**
 * Open-TWR Browser-Local CSV Auto-Detector & Parsers.
 *
 * Supports:
 *   1. Generic CSV (`date,nav,cashflow` — works with any broker worldwide)
 *   2. Fidelity History CSV (auto-detects Run Date / Action / Amount / Balance)
 *   3. Charles Schwab CSV (auto-detects Date / Action / Amount / Balance)
 *   4. Interactive Brokers (IBKR) Activity Statement CSV (Net Asset Value + Deposits & Withdrawals)
 *   5. Robinhood CSV (Activity Date / Trans Code / Amount)
 *
 * Strictly local — runs inside browser RAM with zero network calls.
 */

(function (globalScope) {
  "use strict";

  function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    const clean = String(text || "").replace(/^\uFEFF/, "");

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && clean[i + 1] === "\n") i++;
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
    return rows;
  }

  function normalizeDate(raw) {
    const s = String(raw || "").trim().replace(/"/g, "");
    if (!s) return null;
    // YYYY-MM-DD (possibly with timestamp)
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // MM/DD/YYYY
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    }
    // YYYY/MM/DD
    m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
    if (m) {
      return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    }
    return null;
  }

  function parseNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    let s = String(raw).trim().replace(/[$,%\s]/g, "");
    if (!s || s === "--" || s === "N/A") return NaN;
    let neg = false;
    if (s.startsWith("(") && s.endsWith(")")) {
      neg = true;
      s = s.slice(1, -1);
    }
    const val = Number(s);
    if (!Number.isFinite(val)) return NaN;
    return neg ? -val : val;
  }

  function isExternalCashflowLabel(actionText) {
    const a = String(actionText || "").toLowerCase();
    return (
      a.includes("electronic funds transfer") ||
      a.includes("contribution") ||
      a.includes("deposit") ||
      a.includes("withdrawal") ||
      a.includes("wire") ||
      a.includes("ach") ||
      a.includes("moneylink") ||
      a.includes("journal") ||
      a.includes("transfer")
    );
  }

  function parseIbkrActivityStatement(rows) {
    const valuations = [];
    const cashflows = [];
    const warnings = [];
    let navHeader = null;
    let dwHeader = null;

    for (const r of rows) {
      const section = (r[0] || "").toLowerCase();
      const rowType = (r[1] || "").toLowerCase();

      if (section.includes("net asset value") || section.includes("account value")) {
        if (rowType === "header") {
          navHeader = r.map((x) => x.toLowerCase());
        } else if (rowType === "data" && navHeader) {
          const dtIdx = navHeader.findIndex((h) => h.includes("date"));
          const totIdx = navHeader.findIndex((h) => h === "total" || h.includes("total value") || h.includes("nav"));
          if (dtIdx >= 0 && totIdx >= 0) {
            const d = normalizeDate(r[dtIdx]);
            const v = parseNumber(r[totIdx]);
            if (d && Number.isFinite(v) && v > 0) valuations.push({ date: d, nav: v });
          }
        }
      } else if (section.includes("deposits & withdrawals") || section.includes("cash report")) {
        if (rowType === "header") {
          dwHeader = r.map((x) => x.toLowerCase());
        } else if (rowType === "data" && dwHeader) {
          const dtIdx = dwHeader.findIndex((h) => h.includes("settle date") || h.includes("date"));
          const amtIdx = dwHeader.findIndex((h) => h.includes("amount"));
          if (dtIdx >= 0 && amtIdx >= 0) {
            const d = normalizeDate(r[dtIdx]);
            const a = parseNumber(r[amtIdx]);
            if (d && Number.isFinite(a) && Math.abs(a) > 1e-9) {
              cashflows.push({ date: d, amount: a, note: r[dwHeader.indexOf("description")] || "IBKR Cashflow" });
            }
          }
        }
      }
    }

    if (valuations.length < 2) {
      warnings.push("IBKR file detected, but fewer than 2 Net Asset Value date rows were found.");
    }
    return { broker: "Interactive Brokers (IBKR)", valuations, cashflows, warnings };
  }

  function parseTableCsv(rows) {
    // Find header row (skip broker disclaimer preamble lines)
    let hdrIdx = -1;
    let headers = [];
    for (let i = 0; i < Math.min(rows.length, 25); i++) {
      const lower = rows[i].map((c) => c.toLowerCase());
      const hasDate = lower.some((c) => c.includes("date"));
      const hasVal = lower.some(
        (c) =>
          c.includes("nav") ||
          c.includes("balance") ||
          c.includes("value") ||
          c.includes("amount")
      );
      if (hasDate && hasVal) {
        hdrIdx = i;
        headers = lower;
        break;
      }
    }
    if (hdrIdx < 0) {
      throw new Error(
        "Could not detect CSV header row. Expected columns like `date, nav, cashflow` (or Fidelity/Schwab/IBKR export)."
      );
    }

    const joined = headers.join("|");
    let broker = "Generic CSV";
    if (joined.includes("run date") || joined.includes("settlement date")) broker = "Fidelity";
    else if (joined.includes("fees & comm") || joined.includes("schwab")) broker = "Charles Schwab";
    else if (joined.includes("trans code") || joined.includes("activity date")) broker = "Robinhood";

    const dateCol = headers.findIndex((h) => h === "date" || h.includes("run date") || h.includes("activity date") || h.includes("date"));
    const navCol = headers.findIndex(
      (h) =>
        h === "nav" ||
        h.includes("account value") ||
        h.includes("total value") ||
        h.includes("portfolio value") ||
        h.includes("ending balance") ||
        h.includes("cash balance") ||
        h === "balance" ||
        h === "value"
    );
    const cfCol = headers.findIndex(
      (h) => h.includes("cashflow") || h.includes("cash_flow") || h.includes("deposit") || h.includes("net_flow")
    );
    const actionCol = headers.findIndex((h) => h.includes("action") || h.includes("description") || h.includes("trans code"));
    const amtCol = headers.findIndex((h) => h === "amount" || h.includes("amount ($)") || h.includes("net amount"));

    const valuations = [];
    const cashflows = [];
    const warnings = [];
    let skipped = 0;

    for (let i = hdrIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const d = normalizeDate(r[dateCol]);
      if (!d) {
        skipped++;
        continue;
      }
      if (navCol >= 0) {
        const nav = parseNumber(r[navCol]);
        if (Number.isFinite(nav) && nav > 0) {
          valuations.push({ date: d, nav });
        }
      }
      if (cfCol >= 0) {
        const cf = parseNumber(r[cfCol]);
        if (Number.isFinite(cf) && Math.abs(cf) > 1e-9) {
          cashflows.push({ date: d, amount: cf, note: cf > 0 ? "Deposit" : "Withdrawal" });
        }
      } else if (actionCol >= 0 && amtCol >= 0) {
        const act = r[actionCol] || "";
        const amt = parseNumber(r[amtCol]);
        if (Number.isFinite(amt) && Math.abs(amt) > 1e-9 && isExternalCashflowLabel(act)) {
          cashflows.push({ date: d, amount: amt, note: act.slice(0, 48) });
        }
      }
    }

    if (skipped > 0) {
      warnings.push(`Skipped ${skipped} non-data footer/blank row(s).`);
    }
    if (valuations.length < 2) {
      warnings.push(
        "Fewer than 2 account value (NAV/Balance) rows found. For full TWR, include periodic account balances (see Generic CSV template)."
      );
    }

    return { broker, valuations, cashflows, warnings };
  }

  function parseBrokerCsv(csvText) {
    const rows = parseCsvRows(csvText);
    if (rows.length < 2) {
      throw new Error("CSV appears empty or has fewer than 2 rows.");
    }
    // Detect IBKR multi-section Activity Statement
    const isIbkr = rows.slice(0, 15).some(
      (r) =>
        r.length >= 3 &&
        ((r[0] || "").toLowerCase() === "statement" ||
          (r[0] || "").toLowerCase().includes("net asset value")) &&
        ((r[1] || "").toLowerCase() === "header" || (r[1] || "").toLowerCase() === "data")
    );
    if (isIbkr) {
      return parseIbkrActivityStatement(rows);
    }
    return parseTableCsv(rows);
  }

  /**
   * Realistic 3-year anonymized Demo Dataset (2024-01-02 to 2026-12-18) with
   * annual +$7,000 IRA deposits and a -$3,000 withdrawal so users see why TWR matters!
   */
  const DEMO_CSV = [
    "date,nav,cashflow",
    "2024-01-02,25000.00,0",
    "2024-02-01,25950.00,0",
    "2024-03-01,27420.00,0",
    "2024-04-01,28100.00,0",
    "2024-05-01,27180.00,0",
    "2024-06-03,29040.00,0",
    "2024-07-01,30650.00,0",
    "2024-08-01,31200.00,0",
    "2024-09-03,32050.00,0",
    "2024-10-01,32980.00,0",
    "2024-11-01,33600.00,0",
    "2024-12-02,35400.00,0",
    "2025-01-02,42150.00,7000",
    "2025-02-03,43890.00,0",
    "2025-03-03,42100.00,0",
    "2025-04-01,39850.00,0",
    "2025-05-01,42900.00,0",
    "2025-06-02,45600.00,0",
    "2025-07-01,47800.00,0",
    "2025-08-01,48450.00,0",
    "2025-09-02,46900.00,-3000",
    "2025-10-01,48700.00,0",
    "2025-11-03,51200.00,0",
    "2025-12-01,53100.00,0",
    "2026-01-02,60850.00,7000",
    "2026-02-02,62400.00,0",
    "2026-03-02,60100.00,0",
    "2026-04-01,63500.00,0",
    "2026-05-01,66800.00,0",
    "2026-06-01,69400.00,0",
    "2026-07-01,71900.00,0",
    "2026-08-03,70200.00,0",
    "2026-09-01,73800.00,0",
    "2026-10-01,76100.00,0",
    "2026-11-02,74900.00,0",
    "2026-12-18,78450.00,0",
  ].join("\n");

  const TEMPLATE_CSV = [
    "date,nav,cashflow",
    "2026-01-02,20000.00,0",
    "2026-02-02,21100.00,0",
    "2026-03-02,26500.00,5000",
    "2026-04-01,27800.00,0",
  ].join("\n");

  const OpenTwrParsers = {
    parseCsvRows,
    normalizeDate,
    parseNumber,
    parseBrokerCsv,
    DEMO_CSV,
    TEMPLATE_CSV,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = OpenTwrParsers;
  }
  globalScope.OpenTwrParsers = OpenTwrParsers;
})(typeof window !== "undefined" ? window : globalThis);
