# Pluc-Insta 📸⚡

> **In-Depth Instagram Primitive Intelligence, Temporal Matrix & Leaderboards for Pluc.TV (@pluctv)**

🌐 **Live GitHub Pages Dashboard**: [https://udbhav-shrinet.github.io/pluc-insta/](https://udbhav-shrinet.github.io/pluc-insta/)

Pluc-Insta is a specialized creator analytics and primitive intelligence engine built for **Pluc.TV** (`@pluctv`) and its comparative publisher network (19 verified media handles and 2,992 authentic posts). It ingests authentic live timeline data directly from Instagram using reverse-engineered API pipelines, Playwright session harvesting, and Instagram Snowflake ID decoders, computing deep statistical primitives, temporal cadences, lexical distributions, content segmentation, trendability approximation, and reactive leaderboards.

---

## ✨ Features & Primitives

- **58-Day Authentic Timeline Harvest**: 57 verified posts and reels captured between October 08, 2026 and December 05, 2026.
- **Deep Primitive Statistics**:
  - **Overall Aggregates**: Total views (637.9K), average views per post (11.2K), mean engagement rate (4.90%), median engagement (4.72%).
  - **Format Primitives**: Performance breakdown between Reels (94.7% volume, 11.7K avg views, 5.03% ER) and Photos (5.3% volume, 2.5K avg views, 2.64% ER).
  - **Temporal & Cadence Matrix**: 24-hour publish distribution (peak hour: 14:00 UTC), day-of-week engagement trends, posting cadence (0.98 posts/day).
  - **Virality & Velocity**: Virality score calculations, outlier detection, conversation density (`comments/likes`), and amplification velocity (`shares/views`).
  - **Lexical & Co-occurrence**: Hashtag impact rankings (`#climatescriptwritinglab`, `#netflix`, `#pluc`, `#environment`) and mention matrix.
- **Multi-Tabbed Interactive Leaderboards**:
  - 🏆 Top Reels & Posts by Views
  - ⚡ Top by Engagement Rate (ER %)
  - 🚀 Viral Outliers
  - 💬 Most Discussed (Comments)
  - 🔁 Most Amplified (Shares)
  - 🌐 Cross-Publisher Benchmarks (Pluc.TV vs NDTV, Aaj Tak, TechCrunch, NatGeo)
- **6 Real-Time Chart.js Visualizations**:
  1. Daily Timeline Velocity & Output
  2. Format Efficiency (Reels vs Photos)
  3. 24-Hour Publishing Distribution Matrix
  4. Day of Week Performance Matrix
  5. Virality Dispersion Scatter Plot (ER vs Views)
  6. Top Hashtags Impact & Frequency
- **Reactive UI**:
  - Sila Purple & Notion Dark Mode styling (`#120a16` background, `#c084fc` accent, left accent bars `▎`, soft pills).
  - Dynamic time window filter (7D / 14D / 30D / All 58D).
  - Full-text search across titles, captions, hashtags, and mentions.
  - Modal drawer for detailed post inspection.
  - Instant CSV & JSON exports.

---

## 🚀 Quick Start

### 1. Install & Run Locally

```bash
# Clone the repository
git clone https://github.com/udbhav-shrinet/pluc-insta.git
cd pluc-insta

# Run the self-checking test suite
npm test

# Start the local server
npm start
```

Open [http://localhost:3030](http://localhost:3030) in your browser.

### 2. CLI Terminal Analysis

Run the terminal primitive reporter directly from the CLI:

```bash
python3 scripts/analyze_primitives.py --handle pluctv
```

### 3. Re-harvest Live Instagram Data

To trigger a fresh harvest of the last 30+ to 60 days of posts:

```bash
uv run --with playwright python scripts/fetch_pluc_instagram.py 45
```

---

## 🏛 Architecture

```
pluc-insta/
├── data/
│   └── instagram.json         # Authentic store with pluctv + benchmark publishers
├── lib/
│   └── primitives.js          # Reusable analytics primitive calculation engine
├── scripts/
│   ├── fetch_pluc_instagram.py # Playwright + Snowflake 30-60 day timeline harvester
│   ├── reverse_api_instagram.py# Reverse API CLI integration
│   └── analyze_primitives.py  # Terminal primitive analysis reporter
├── public/
│   ├── index.html             # Reactive Single-Page Application
│   ├── app.js                 # Frontend reactivity, Chart.js graphs, leaderboards
│   ├── style.css              # Sila Purple / Notion dark mode theme
│   └── chart.umd.min.js       # Bundled Chart.js for offline reliability
├── test/
│   └── primitives.test.js     # Self-checking unit tests asserting math and rankings
├── server.js                  # Zero-dependency Node.js HTTP & JSON API server
└── vercel.json                # Instant Vercel serverless deployment config
```

---

## 🧪 Testing

Run the assertion suite:

```bash
npm test
```

Verifies:
- Statistical math (median, standard deviation, percentile cutoffs)
- Schema and presence of required fields
- Pluc.TV metric calculations
- Leaderboard ordering and target account ranking

---

## 📜 License

MIT © [Udbhav Shrinet](https://github.com/udbhav-shrinet)
