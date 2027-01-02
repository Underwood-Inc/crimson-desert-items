# Crimson Desert Items

React browser for the Crimson Desert item catalog (7,534 items). The catalog is the SQLite database `public/data/crimson-desert-items.sqlite`. The app queries that database for listing, filtering, metric sorting, best-in-slot rankings, search, and item details. Item icons live in `public/icons/`.

## Develop

```bash
pnpm install
pnpm dev
```

```bash
pnpm test
pnpm build
pnpm preview
```

After regenerating `public/data/crimson-desert-items.sqlite` from upstream restores, run `pnpm run build:catalog-database` (also invoked by `pnpm build` and `pnpm test`) to apply idempotent catalog fixes: taxonomy, pet trust foods, item icons, reference integrity, and abyss usable-on data. Refresh CrimsonDB scrape inputs with `pnpm run refresh:game-data`.

`pnpm build` writes a static site to `dist/`. That folder contains the built app, `data/crimson-desert-items.sqlite`, and every item icon. `pnpm preview` serves `dist/` locally.

The SQLite file must be served over HTTP. Opening `index.html` or the `.sqlite` file directly from disk will not load the catalog.

Asset URLs are relative, so the same build works at a domain root and on a GitHub Pages project path such as `/crimson-desert-items/`.

## GitHub Pages

1. Commit this source, including `public/data/crimson-desert-items.sqlite`, `public/icons/`, and `.github/workflows/pages.yml`, and push it to the default branch.
2. In the repository, open Settings → Pages and set Source to GitHub Actions.
3. The Pages workflow builds the static site and publishes `dist/`.

The project site is `https://underwood-inc.github.io/crimson-desert-items/`.

## Features

- Virtualized list of every item
- Filters: category, subcategory, rarity, usable character, DLC, quest reward
- Search: quoted exact phrases, space-separated AND, `|` for OR, trailing `*` for prefix
- Sort by any catalog metric using base or max refined values
- Best-in-slot ranking for the selected metric, grouped by slot
- Hover cards with the item picture and details; the card stays open while the pointer is on the item or the card, and the card content scrolls

## Data

- SQLite schema version 1.0.0
- 11 categories
- 66 metrics
- Full-text search through the `item_search` FTS5 table
