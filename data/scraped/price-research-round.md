# Price research round (th.gl scrape + merge)

## Sources

- [Crimson Desert Database (th.gl)](https://crimsondesert.th.gl/db) — item pages with `PRICE` sell lines and vendor stock links
- Existing merge pipeline: `scripts/scrape-thgl-prices.mjs` → `data/scraped/thgl-prices.jsonl` → `scripts/merge-thgl-into-sqlite.mjs` → `scraped_prices` in SQLite

## Actions this round

1. Rebuilt scrape name targets from all craft recipes (`scripts/build-scrape-targets.mjs`, 1938 names).
2. Scraped **25** additional th.gl item pages not yet in `thgl-prices.jsonl` (`THGL_LIMIT=25`, 873 total rows in jsonl).
3. Re-ran full th.gl merge into `public/data/crimson-desert-items.sqlite`.

## Crafting helper counts

| Metric | Before (f700958 baseline) | After merge |
| --- | ---: | ---: |
| Craftable | 1648 | 1648 |
| Complete (cost + sell) | 332 | **452** |
| Incomplete | 1316 | 1196 |
| Missing material price | 866 | **581** |
| Missing sell price | 1033 | **1021** |
| Cannot sell | 43 | 43 |

+120 newly **complete** profit rows from additional vendor/sell/listed copper in `scraped_prices` (no invented prices).

## Still missing (representative reasons)

- **No published sell price** on th.gl and no `item_stats` sell row — craft outputs and quest items often have no merchant sell value.
- **Materials with vendors only on pages we have not scraped yet** — 581 recipes still lack a full material cost chain; continue `scrape-thgl-prices.mjs` over remaining index hrefs.
- **Cannot sell** (43) — excluded from sell-price completeness by design.
- **Vendor stock rows unmatched** to catalog ids (see `thgl-merge-report.json` `stockUnmatched`) — name/href ambiguity, event items, or placeholders (`#` suffix names).

No Game8/Fextralife prices were added this round without a verifiable copper amount on the page; th.gl remained the authoritative online source matching our merge pipeline.