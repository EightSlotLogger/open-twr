# Open-TWR

**Zero-upload, 100% browser-local Time-Weighted Return (TWR) & Benchmark (`SPY` / `QQQ` / `VTI`) Portfolio Calculator.**

Most retail brokerages inflate or distort your return percentage whenever you add a Roth IRA contribution, DCA deposit, or withdrawal. **Open-TWR** computes institutional-grade **Time-Weighted Return (TWR)**, **Annualized CAGR**, **Money-Weighted Return (XIRR)**, **Max Drawdown**, and **Public Market Equivalent (PME)** entirely inside your browser's local RAM — with **zero servers, zero accounts, and zero uploads**.

---

## Privacy Guarantee (Verifiable)

1. **Zero Backend**: Pure static HTML/CSS/Vanilla ES2022 JS hosted on GitHub Pages (`$0/month`).
2. **Strict Content Security Policy**: `connect-src 'self'` prevents the browser from sending your CSV data to any third-party domain.
3. **Verify It Yourself**: Open `index.html`, open Browser DevTools → **Network** tab, drop your CSV file, and confirm **0 outgoing requests**.
4. **Percentage-Only Share Card**: The 1-click **Export Privacy Card (PNG)** renders only percentages (`TWR`, `CAGR`, `vs SPY`, `Max Drawdown`) — **zero `$` dollar amounts** ever appear on the exported image.

---

## Supported CSV Formats

- **Generic CSV** (recommended, works with any broker worldwide):
  ```csv
  date,nav,cashflow
  2026-01-02,20000.00,0
  2026-02-02,21100.00,0
  2026-03-02,26500.00,5000
  2026-04-01,27800.00,0
  ```
- **Fidelity**, **Charles Schwab**, **Interactive Brokers (IBKR Activity Statement)**, and **Robinhood** CSV exports (auto-detected).

---

## Financial Math

- **Time-Weighted Return (TWR)**: Chain-links sub-period returns between every external cashflow (`CF > 0` for deposits, `CF < 0` for withdrawals):
  $$r_i = \frac{V_i - CF_i}{V_{i-1}} - 1, \qquad \text{TWR} = \prod_i (1 + r_i) - 1$$
- **XIRR (Money-Weighted Return)**: Annualized internal rate of return across exact cashflow dates.
- **Public Market Equivalent (PME)**: Simulates investing your exact initial NAV and exact deposit/withdrawal dates into `SPY`, `QQQ`, or `VTI` (split- and dividend-adjusted closes updated every weekday via GitHub Actions).

---

## Local Usage & Testing

Open `index.html` directly in any modern browser (works offline via `file://` as well as `https://`).

Run the automated financial math & CSV parser unit tests (macOS built-in JavaScriptCore):
```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/test_engine_and_parsers.js
```

Refresh benchmark data (`SPY`, `QQQ`, `VTI` 2015–present):
```bash
python scripts/update_benchmarks.py
```

---

## License & Disclaimer

MIT License — 100% free and open source. Educational tool only; not financial advice.
