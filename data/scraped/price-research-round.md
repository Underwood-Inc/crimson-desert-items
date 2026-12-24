# Price research round (th.gl scrape + merge)

## Sources

- [Crimson Desert Database (th.gl)](https://crimsondesert.th.gl/db) — item pages with `PRICE` sell lines and vendor stock links
- Existing merge pipeline: `scripts/scrape-thgl-prices.mjs` → `data/scraped/thgl-prices.jsonl` → `scripts/merge-thgl-into-sqlite.mjs` → `scraped_prices` in SQLite

## Actions this round

1. Rebuilt scrape name targets from all craft recipes (`scripts/build-scrape-targets.mjs`, 1938 names).
2. Scraped additional th.gl item pages into `thgl-prices.jsonl` (873 → **1272** hrefs with `THGL_ALL_INDEX=1` batches; **1366** of **2638** index pages still unscraped).
3. Re-ran full th.gl merge after each batch into `public/data/crimson-desert-items.sqlite`.
4. Scrape queue is sorted **materials → consumables → recipes** first when `THGL_ALL_INDEX=1`.

## Crafting helper counts

| Metric | Before (f700958 baseline) | After merge |
| --- | ---: | ---: |
| Craftable | 1648 | 1648 |
| Complete (cost + sell) | 332 | **494** (after description-aware unique-name merge) |
| Incomplete | 1316 | 1154 |
| Missing material price | 866 | **543** |
| Missing sell price | 1033 | **978** |
| Cannot sell | 43 | 43 |

**th.gl index scrape progress (this follow-up):**

| | Count |
| --- | ---: |
| Index pages | 2638 |
| Scraped hrefs in `thgl-prices.jsonl` (start of follow-up) | 873 |
| After `7ab6a0e` / review (`c482d98`) | **1504** |
| After full `THGL_ALL_INDEX` pass (this follow-up) | **2612** unique hrefs in jsonl |
| Index pages still without a stored scrape row | **26** (equipment and miscellaneous — horse armor, crowns, contribution flags, nobility degrees, abyss artifact chests, one recipe; pages where scrape returned no PRICE/vendors) |

**Description merge fix:** `resolveItemForThglPage` now accepts a **unique exact catalog name** when th.gl text is a paraphrase or short catalog blurb, and rejects same-name collisions only when another scraped th.gl page matches the catalog description (e.g. trade vs apiary **Honey**). Re-merge moved `scraped_prices` **5893 → 6469** rows (`skippedDescriptionMismatch` **567 → 2**). **468** sellable unique-name gaps with th.gl `priceCopper` all received merged prices; **+42** craft rows became complete (**452 → 494**).

+120 **complete** rows came from the earlier merge (`7ab6a0e`); the full index scrape plus this resolver fix added vendor/sell data for previously skipped unique-name matches.

## Still missing (representative reasons)

- **No published sell price** on th.gl and no `item_stats` sell row — craft outputs and quest items often have no merchant sell value.
- **Materials with vendors only on pages we have not scraped yet** — 581 recipes still lack a full material cost chain; continue `scrape-thgl-prices.mjs` over remaining index hrefs.
- **Cannot sell** (43) — excluded from sell-price completeness by design.
- **Vendor stock rows unmatched** to catalog ids (see `thgl-merge-report.json` `stockUnmatched`) — name/href ambiguity, event items, or placeholders (`#` suffix names).

No Game8/Fextralife prices were added this round without a verifiable copper amount on the page; th.gl remained the authoritative online source matching our merge pipeline.