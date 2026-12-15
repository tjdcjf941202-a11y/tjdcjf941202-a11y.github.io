# 숯향기본가 수원정자점

Official one-page website, Korean at `/` and English at `/en/`. Static HTML and CSS. Edit the data files, then regenerate:

```bash
node scripts/build.mjs
node scripts/validate.mjs
```

`scripts/validate.mjs` checks that the visible name, address, phones, hours, and menu prices match the JSON-LD. It does not need a network connection.

## Change the domain

1. Set `siteUrl` in `data/site.json` to the live `https` origin, with no path and no trailing slash. Example: `https://www.example.com`
2. Run `node scripts/build.mjs`.

That rewrites canonical URLs, hreflang, Open Graph, JSON-LD `@id`, `sitemap.xml`, `robots.txt`, and `llms.txt`. The checked-in `siteUrl` is the current public address. Replace it when a permanent domain is connected.

## Change the phone, hours, or name

Edit `data/site.json`, then rebuild.

| What | Field |
|---|---|
| Korean name | `nameKo`, `nameKoShort` |
| English name | `nameEn`. Set `nameEnProvisional` to `false` after the owner confirms it. |
| Main phone | `phones.primary.display` and `phones.primary.tel` |
| Landline | `phones.secondary.display` and `phones.secondary.tel` |
| Hours | `hours.opens`, `hours.closes`, `hours.breakStart`, `hours.breakEnd`, `hours.lastOrder` |
| Address | `address` and `directionsKo` / `directionsEn` |
| Map buttons | `maps` |

The Korean hours sentence in the FAQ is built from `hours`. Keep times as `HH:MM` in 24-hour form.

## Change the menu

Edit `data/menu.json`, then rebuild. Each item needs `name_ko`, `name_en`, `price_krw` (integer won; `0` uses the included/무료 labels), and `desc_ko` / `desc_en`. Set `weight_g` to a number or `null`.

Do not add a dish that is not on the printed menu. Prices on the page and in the Menu JSON-LD both come from this file.

Image alt text is in `data/images.json`. Photos live in `images/`. `01_storefront-800.webp` is a smaller copy of the storefront photo for phones. If you replace `01_storefront.webp`, replace that smaller file too.

## Deploy

The site is the repository root: `index.html`, `en/index.html`, `css/`, `images/`, `robots.txt`, `sitemap.xml`, `llms.txt`, and `404.html`.

On Vercel, import the repo with no build command and output set to the project root. `vercel.json` only adds headers. Serve it over HTTPS, then put that origin in `siteUrl` and rebuild before pointing a domain at it.

After launch, add the domain in Google Search Console and submit `sitemap.xml`.

## Placeholders still to confirm

- English name **Suchyang Gibonga Suwon Jeongja** is provisional (`nameEnProvisional`).
- `siteUrl` is the current public address. Replace it when a permanent domain is connected.
- Hours, confirmed by the owner from Naver Place: daily 11:30–21:50, break 15:00–16:00, last order 20:40 KST. No regular closed day.
- Group seating is table seating (입식) for 16–26 people.
- Published payment methods are 지역화폐 and Zero Pay. Other methods are not stated.
- Today’s two special dishes are not on the site.
- A printed English menu inside the restaurant is not stated. The site itself is in English, and the FAQ says to ask the staff.
- No Instagram link. `instagram.confirmed` is `false`.
- Coordinates are in the Restaurant JSON-LD only. They are not printed on the page.
