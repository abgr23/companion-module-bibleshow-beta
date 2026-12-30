## BibleShow (Beta - HTTP API v1)

Controls **BibleShow 5.5+** via its new JSON **HTTP API (v1)** (default port **`28283`**; instances 1–4 use ports `28282–28285`).

This beta module (`bibleshow-beta`) installs **side-by-side** with the legacy `bibleshow` module (port `8282`) without overwriting it.

### Setup
1. In **BibleShow 5.5+**, tick **Remote access**.
2. Confirm the port in BibleShow (this beta module defaults to **`28283`**).
3. Enter the BibleShow PC's IP address (e.g. `127.0.0.1` if local, or a LAN IP / plain hostname / `*.local`).
4. If PIN protection is enabled in BibleShow and Companion runs on a different PC, enter the **PIN** in the connection settings. *(Loopback `127.0.0.1` bypasses PIN.)*

### What's New in API v1 Beta
- **Real-time SSE (`/api/v1/events`)**: Instant button/tally updates with automatic reconnect and polling fallback.
- **Native JSON `POST /commands/*`**: `show`, `preview`, `freeze`, `hide`, `next-verse`, `prev-verse`, `next-chapter`, `prev-chapter`, plus **Custom API v1 Command** for future endpoints (e.g. `set-font`).
- **Parallel Bible Controls (1–4 versions)**: `set-versions`, `add-version`, `remove-version`, `set-primary`, and `version_in_set` feedback.
- **USFM Book Codes & Live Localization**: Pulls live localized book abbreviations and chapter/verse counts directly from `/api/v1/books` and `/api/v1/chapter` (LRU-cached to stay far under the 30 req / 10s rate limit).
- **PIN Authentication**: Uses `POST /api/v1/auth` Bearer tokens with automatic retry on `401`.
- **Stream Deck XL Workflows**: Full 14-slot Book → Chapter → Verse **Picker**, persistent **History** (`~/.bibleshow-beta-companion-history.json`), and offline **TSK Cross-References** with pin/follow behavior.

### Note on Font Size
The legacy module's Windows Font Bridge is intentionally excluded from this beta module so it stays pure HTTP API v1 with zero external scripts. Once BibleShow adds a native font-size command (e.g. `set-font`), you can trigger it directly via **Send Custom API v1 Command** or a future beta update.

### Credits
- **BibleShow 5** is developed by **Miodrag Recheşan** (Romania, [BibleShow.net](https://www.bibleshow.net) / `contact@BibleShow.net`), with digital signing supported by **eBiblia Ministries**.
- Cross-reference data from [OpenBible.info](https://www.openbible.info/labs/cross-references/) (CC-BY), derived from the public-domain *Treasury of Scripture Knowledge*.
