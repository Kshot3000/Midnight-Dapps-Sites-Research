# Share cards

The 1200 × 630 pictures shown when someone posts a link to a hub page.

- `cards.mjs` holds each card's words, colors and drawing.
- `node scripts/share-cards/make.mjs [card ...]` draws them into `sites/hub/assets/share/`. It needs Playwright; set `CHROMIUM_PATH` to use another Chromium.
- `meta.mjs` adds the tags while `npm run build:pages` runs. A page gets the card named after its folder, or the one listed in `byRoute`. The pages under it, such as its simulator, share that card.

A page with its own `og:image` tags keeps them. The build stops if a page has no card, so a new app needs one of the two.
