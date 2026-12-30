# Responsive Test Report (Measured via Playwright)

Tested live against the built Next.js production server (`http://127.0.0.1:3111/models`) using headless Chromium (`playwright_models_qa.py`).

| Theme | Viewport | Doc Overflow | `scrollWidth / clientWidth` | First Row Top | Full Rows Above Fold | Visible `Chat` Links | Clipped `Chat` Links |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dark | `1366×768` | **No** | `1366 / 1366` | `426px` | `5` | `50` | **`0`** |
| Dark | `1440×900` | **No** | `1440 / 1440` | `426px` | `7` | `50` | **`0`** |
| Dark | `1280×720` | **No** | `1280 / 1280` | `426px` | `4` | `50` | **`0`** |
| Dark | `1024×768` | **No** | `1024 / 1024` | `447px` | `4` | `50` | **`0`** |
| Dark | `768×1024` | **No** | `768 / 768` | `526px` | `7` | `50` | **`0`** |
| Dark | `390×844` | **No** | `390 / 390` | *(mobile cards)* | — | `50` | **`0`** |
| Light | `1366×768` | **No** | `1366 / 1366` | `426px` | `5` | `50` | **`0`** |
| Light | `1440×900` | **No** | `1440 / 1440` | `426px` | `7` | `50` | **`0`** |
| Light | `1280×720` | **No** | `1280 / 1280` | `426px` | `4` | `50` | **`0`** |
| Light | `1024×768` | **No** | `1024 / 1024` | `447px` | `4` | `50` | **`0`** |
| Light | `768×1024` | **No** | `768 / 768` | `526px` | `7` | `50` | **`0`** |
| Light | `390×844` | **No** | `390 / 390` | *(mobile cards)* | — | `50` | **`0`** |

**Result:** 12 / 12 viewport-theme runs passed with **0 document overflow** and **0 clipped `Chat` buttons** (600 / 600 button checks passed).
