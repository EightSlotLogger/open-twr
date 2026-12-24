# Open-TWR

**Live App:** 👉 **[https://eightslotlogger.github.io/open-twr/](https://eightslotlogger.github.io/open-twr/)**

**Did your portfolio actually beat `SPY`, `QQQ`, or `VTI` — after stripping out deposits and withdrawals?**

Most retail brokerages distort your return percentage whenever you add a Roth IRA contribution, DCA deposit, or withdrawal, and almost none show what would have happened if you had invested those **exact same cashflows** into an index ETF on the exact same dates.

**Open-TWR** runs **100% locally in your browser** (zero servers, zero accounts, zero data uploads) to compute:
- **True Time-Weighted Return (TWR)** — deposit- and withdrawal-adjusted investing skill
- **Same-Cashflow ETF Benchmark (PME)** — exact ending wealth comparison against `SPY`, `QQQ`, `VTI`, or **All 3 ETFs** simultaneously
- **Annualized CAGR, Money-Weighted XIRR & Max Drawdown**
- **1-Click Privacy Share Card (PNG)** — percentage-only chart with zero `$` dollar amounts shown

---

## Privacy Guarantee (No Data Upload)

1. **Zero Backend**: Pure static HTML/CSS/Vanilla ES2022 JS hosted on GitHub Pages (`$0/month`).
2. **Strict Content Security Policy**: `connect-src 'self'` prevents the browser from sending your data to any third-party server.
3. **Verify It Yourself**: Open Browser DevTools → **Network** tab, upload a CSV or enter numbers manually, and confirm **0 outgoing requests**.

---

## How to Use

1. **Upload Broker CSV** (auto-detects **Fidelity**, **Charles Schwab**, **Interactive Brokers (IBKR) Activity Statement**, **Robinhood**, or generic 3-column CSV), **OR**
2. **Guided Manual Input** — type 2 or more dates with your account total and any bank deposits (`+`) / withdrawals (`-`) directly in the browser.
3. Switch between **`S&P 500 (SPY)`**, **`Nasdaq (QQQ)`**, **`Total US (VTI)`**, or **`All 3 ETFs`**, filter by **`ALL / YTD / 1Y / 3Y`** or custom dates, and export a percentage-only PNG card.

---

## Automated Daily Market Data

Split- and dividend-adjusted closes for `SPY`, `QQQ`, and `VTI` (`2015–present`) are refreshed automatically every weekday after US market close via GitHub Actions (`.github/workflows/update-benchmarks.yml`).

---

## Built By

**[Eight-Slot Logger](https://eightslotlogger.github.io/)** — Automated personal systematic US equity log · [Threads](https://www.threads.net/@eightslotlogger) · [Bluesky](https://bsky.app/profile/eightslotlogger.bsky.social)

## License & Disclaimer

MIT License — 100% free and open source. Educational tool only; pre-tax math only; not financial advice.
