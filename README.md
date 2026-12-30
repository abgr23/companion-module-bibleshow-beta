# companion-module-bibleshow-beta

Beta **Bitfocus Companion** module for **BibleShow 5.5+** using the new native JSON **HTTP API (v1)** (default port **`28283`**).

Designed to run **side-by-side** with the legacy `bibleshow` module (port `8282`, HTML scraping) under its own ID: **`bibleshow-beta`**.

## Key Features
- **Real-Time SSE (`/api/v1/events`)** — instant tally/feedback updates (with automatic reconnect + polling fallback).
- **All 12 Native API v1 Commands** — `show`, `preview`, `freeze`, `hide`, `next-verse`, `prev-verse`, `next-chapter`, `prev-chapter`, `set-versions`, `add-version`, `remove-version`, `set-primary`.
- **Parallel Bible Versions (1–4)** — switch single versions, add/remove parallel versions, or cycle primary inside the active parallel set.
- **PIN Authentication** — automatic `POST /api/v1/auth` Bearer token login (plus `X-BibleShow-Pin` fallback and 401 retry).
- **Live Localized Books & Verse Text** — uses `/api/v1/books` (66 verified USFM codes) and LRU-cached `/api/v1/chapter` (`<j>...</j>` markup stripped).
- **Custom API v1 Command** — send any future command (`POST /api/v1/commands/<name>` + JSON body) without waiting for a module update.
- **Stream Deck XL Workflows** — dynamic 14-slot **Picker**, persistent **History** (`~/.bibleshow-beta-companion-history.json`), and offline **TSK Cross-References** (bundled `data/tsk_refs.json.gz`).
- **Ready-to-import XL Pages** (Pages 51–53 so they don't overwrite legacy Pages 31–33):
  - `BibleShowBeta-XL-Page1-Picker.companionconfig` (`Bible Show Beta Picker`)
  - `BibleShowBeta-XL-Page2-History.companionconfig` (`Bible Show Beta History`)
  - `BibleShowBeta-XL-Page3-TSK.companionconfig` (`Bible Show Beta TSK`)

## Installing in Bitfocus Companion
1. In Companion Web UI → **Modules** → **Import module package** (top right) → select `bibleshow-beta-2.0.0-beta.1.tgz`.
2. Add connection **BibleShow (Beta - API v1)** (`127.0.0.1`, port **`28283`**).
3. Ensure **Remote access** is ticked in BibleShow 5.5+.

## Development
```bash
npm test
npx companion-module-check
```

## Credits & Data Sources
- **BibleShow 5** is created and maintained by **Miodrag Recheşan** (Romania, [BibleShow.net](https://www.bibleshow.net) / `contact@BibleShow.net`), with code-signing support provided by **eBiblia Ministries**. Huge thanks to Miodrag for building BibleShow and generously sharing the HTTP API (v1) documentation!
  - *Note*: This is an independent community Bitfocus Companion module and is not officially affiliated with BibleShow.
- **Cross-Reference Data**: Derived from [OpenBible.info](https://www.openbible.info/labs/cross-references/) (CC-BY), based on the public-domain *Treasury of Scripture Knowledge* (TSK).
