# Market interface reference

The market discovery interface was measured against the live Pendle market card view on 29 October 2026. The implementation uses 7571 Works branding, Solana protocol filters, and live Exponent markets; it does not present Pendle markets or promotion claims as 7571 Works data.

## Measured layout

| Viewport | Reference | 7571 Works |
| --- | --- | --- |
| Desktop, 1280px | 56px header; 80px outer margin; 32px grid gap | Same |
| Desktop first card | x=80, y=555.70, width=349.325, height=425.275 | Same |
| Tablet, 900px | 704px grid; 336px cards; 32px gap | Same |
| Phone, 390px | x=16, y=372.413, width=350.4, height=335 | Same |
| Typeface | Inter, weights 400/500/600/700 | Locally bundled Inter, same weights |
| Card corner / padding | 10px / 20px | Same |
| Desktop YT/PT panels | 66.613px height, 16px separation | Same |

The desktop features carousel collapses behind a Featured tab below 1024px. Search, protocol filters, categories, favorites, sorting, table/card modes, and maturity filters operate on the live source data. PT and YT links open their respective trading mode. Missing verified depth, liquidity, and 24h volume values remain em dashes in the corresponding reference-layout slots.

## Validation

- Compared live computed rectangles and screenshots at desktop, tablet, and phone widths; no document overflow on tablet or phone.
- Verified search, favorites add/remove, table/card switching, mobile menu, mobile search, token artwork loading, and YT route selection.
- TypeScript check, all 16 unit tests, and production build passed.
- Screenshots are local review artifacts in `.research/pendle-match/` and are excluded from deployments.

Token artwork provenance is recorded in `THIRD_PARTY_NOTICES.md` and `src/lib/token-icons.json`.
