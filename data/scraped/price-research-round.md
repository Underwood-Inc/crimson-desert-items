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

## External sell + vendor hints (gaming.tools / VULKK / QuestLog)

Michael’s follow-up: th.gl and QuestLog **Price** usually track **vendor buy**, not the **Sell** figures published on [gaming.tools](https://crimsondesert.gaming.tools/) (same numbers as VULKK). Added `scripts/merge-external-price-sources.mjs` with scraped JSON under `data/scraped/`:

- `gaming-tools-sell-prices.json` — labeled sell per item page
- `questlog-prices.json` / `questlog-fillable-vendor.json` — QuestLog **Price** as vendor hint when no named grocer/shop row exists

**Merge rules (SQLite `scraped_prices`, kinds preserved):**

1. Insert **sell** rows with `vendor_name` = gaming.tools item URL when the item had no sell or the old `th.gl PRICE` sell matched vendor buy or disagreed with gaming.tools sell.
2. Insert **vendor** rows with `vendor_name` = `questlog.casual-heroes.com Price` only when there is no named vendor quote and QuestLog price ≠ gaming.tools sell (treated as buy hint for crafting material cost, not sell).
3. Do not overwrite an existing gaming.tools sell; do not add sell for `cannot_sell` items.
4. Future th.gl merges: `scripts/thgl-parse.mjs` no longer emits a sell when `PRICE` equals the sole vendor buy on the page.

**Crafting counts (same catalog, after external merge on `cursor/complete-missing-prices-77f7`):**

| Metric | After th.gl-only (`43f1cc8`) | After gaming.tools + QuestLog merge |
| --- | ---: | ---: |
| Complete | 494 | **700** |
| Incomplete | 1154 | 948 |
| Missing material price | 543 | **165** |
| Missing sell price | 978 | **854** |

**Merge summary:** `scraped_prices` **6469 → 8062**; removed **317** buy-like th.gl sells; removed **908** th.gl sells that disagreed with gaming.tools; added **1540** gaming.tools sells; added **1278** QuestLog vendor hints; **39** cannot-sell skips. Full log: `data/scraped/external-price-merge-report.json`.

**Examples (copper, kind, source):**

- **Peas** — sell **2** ([gaming.tools/peas](https://crimsondesert.gaming.tools/items/peas)); vendor **5** (QuestLog Price; no grocer listing found).
- **Stag Beetle** — sell **11** (gaming.tools); vendor **30** (QuestLog).
- **Mussel** — sell **7** (gaming.tools); no vendor hint.
- **Potato** — sell **5** (gaming.tools); vendor **12** (named th.gl grocers; QuestLog 12 was buy).
- **Bread** — sell **2** (gaming.tools); vendor **6–18** (many named shops; QuestLog 6 was buy).
- **Abalone** — sell **34** (gaming.tools); listed purchase rows unchanged.
- **Bluewake Sail** — sell **15200** (152 silver, gaming.tools); old th.gl **40000** sell removed.
- **Ancient Shield** — sell **574** (gaming.tools); recoverable **15.1** token is shop buyback (**151000** copper at Delesyia), not sell.
- **Cogwheel** (crafting) — `miscellaneous-cogwheel` preferred over duplicate `consumables-cogwheel`; vendor **56** copper on the miscellaneous row only (not copied across ids).

**Still missing sell (854):** gaming.tools pages with no sell figure, `cannot_sell`, or items without a gaming.tools slug match. **Still missing material (165):** no published buy/vendor/list/craft price (e.g. **Peas** has sell + QuestLog hint but no grocer buy; **consumables-cogwheel** remains unpriced by design). Re-run merge after refreshing JSON: `node scripts/merge-external-price-sources.mjs`.