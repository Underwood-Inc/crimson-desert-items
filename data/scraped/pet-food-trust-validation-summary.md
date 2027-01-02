# Pet food trust validation

Generated: 2027-01-02T11:04:15.987Z

Live source: per-pet captures in `pet-food-trust-live-pages.json` (SSR food cards). Comparisons resolve `Item #<gameKey>` to catalog display names via `crimsondb-item-keys.json`.

## Pre-fix (origin/main SQLite vs resolved live capture)

| Metric | Count |
|--------|------:|
| Total pets | 121 |
| Already correct | **0** |
| Wrong (needed pipeline fix) | **121** |

### Notable pets (main before fix)

#### coot
- Main food rows: 89; live (resolved): 88
- Main favorite: (none)
- Live favorite: Golden Apple +100
- Match before fix: no

#### beaver
- Main food rows: 18; live (resolved): 17
- Main favorite: (none)
- Live favorite: Golden Apple +100
- Match before fix: no

#### boarhound
- Main food rows: 633; live (resolved): 257
- Main favorite: (none)
- Live favorite: Lean Bird Meat +35
- Match before fix: no

#### guard-dog-boarhound
- Main food rows: 633; live (resolved): 257
- Main favorite: (none)
- Live favorite: Fine Meat +35
- Match before fix: no

## Post-fix (current SQLite after live-page apply vs resolved live)

**121 / 121** exact match (foods order, resolved names/points, favorite).
