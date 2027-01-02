# Pet food favorite UX

## Two presentation modes

| Case | UI | Why |
|------|-----|-----|
| **Header-only favorite** (Beaver, Coot, …) | `Favorite food` callout above search: label, icon + linked name, `+N` trust badge | Live CrimsonDB lists the favorite in the **Favorite Food** header chip, not as a `food-card-*` row. Golden Apple is not in their food card list, so there is no table row to attach `(Favorite +N)`. |
| **In-list favorite** (Boarhound, Guard Dog Boarhound, …) | No header callout; `(Favorite +N)` beside the item name in the table **Item** column; trust points column stays the list value | Lean Bird Meat / Fine Meat appear as normal food rows on the live page. Pipeline stores `favorite:35` on that row’s link slot, so the row marker is used instead of duplicating the item in the header. |

## Verified pets (1280px and 393px)

- **Beaver / Coot:** `Favorite food` + Golden Apple +100 callout; no `(Favorite +100)` in the table body.
- **Boarhound:** `(Favorite +35)` on Lean Bird Meat row; no `Favorite food` callout.
- **Guard Dog Boarhound:** `(Favorite +35)` on Fine Meat row; no header callout.

Screenshots: `/opt/cursor/artifacts/pet-*-favorite-ux-{1280,393}.png` from `petFoodTrust.e2e.test.ts`.