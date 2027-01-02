# Pet food favorite UX

## Favorite food callout

When the live page has a **Favorite Food** chip, the UI always shows the **`Favorite food`** callout above the search (linked icon + name, table-style `+N` badge)—including when that item also appears in the food list (Boarhound → Lean Bird Meat +35, Guard Dog Boarhound → Fine Meat +35).

## In-row `(Favorite +N)` marker

When the favorite item is a food-card row, the matching table row still gets **`(Favorite +N)`** beside the name (list trust points stay in the points column). Beaver/Coot keep the callout only—Golden Apple is not a food row, so there is no in-row marker.

## Live-page duplicate collapse (121 pets)

Repeated food-card rows for the **same resolved item** are collapsed in the pipeline: same points → one row; different points → higher points kept. See `data/scraped/pet-food-trust-dedup-report.md`.

| Pet | Before (live rows) | After (stored) | Collapsed |
|-----|-------------------|----------------|-----------|
| Boarhound | 257 | **255** | 2 (duplicate Lean Bird Meat +10 groups) |
| Guard Dog Boarhound | 257 | **255** | 2 |

## Verified pets (1280px and 393px)

- **Beaver / Coot:** `Favorite food` + Golden Apple +100; no `(Favorite +100)` in table.
- **Boarhound:** `Favorite food` + Lean Bird Meat +35 callout; one Lean Bird Meat row with `(Favorite +35)`.
- **Guard Dog Boarhound:** `Favorite food` + Fine Meat +35; one Fine Meat row with `(Favorite +35)`.

Screenshots: `/opt/cursor/artifacts/pet-boarhound-favorite-ux-{1280,393}.png`, `pet-guard-dog-boarhound-favorite-ux-{1280,393}.png` (and beaver/coot) from `petFoodTrust.e2e.test.ts`.