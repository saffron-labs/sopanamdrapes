# Sopanam Drapes

Saree and ornaments store, built with React and Vite. It matches the live static site (`saffronlabs.in/sopanamdrapes`) page for page and pixel for pixel, with the same URLs.

## Run it

```bash
npm install
npm run dev       # local dev server
npm run build     # production build in dist/
npm run preview   # serve the build
npm run lint
```

Node 22 or newer.

## What's in it

- Home, five collection pages (Bridal, Festive, Celebrations, Occasions, Everyday), Accessories and the Styling Room.
- Saree pages (`saree.html?id=SA00001`): photo gallery, price, details, care, delivery and returns, the matched ornaments with their total, and similar sarees. Product photos and names on the home page, collection pages and search open it; "Style this saree" still goes to the Styling Room.
- A strip of the store's promises (Silk Mark, insured delivery, 7-day returns, Fort Kochi styling) under the home hero and on saree pages.
- Collection filters: occasion, colour, fabric, price, sort, grid or list, and a slide-in filter panel on phones.
- Styling Room: choose a saree, add ornaments by type, six photo views, zoom, fullscreen, a "Your look" board, three style suggestions, and 10% off ornaments when there are 2 or more.
- Bag, search, account (orders), checkout with order confirmation, wishlist, the WhatsApp prompt, and light and dark themes.
- **Sakhi**, the AI stylist: an "Ask Sakhi" button on every page and a tab in the Styling Room. Sakhi tells the room what to show, and the room tells Sakhi what's on the stage.

The bag, wishlist, orders and WhatsApp details are still saved in the browser only. Connecting them to the backend (`feat/backend-admin`) is the next phase.

## Layout

| Path | What it is |
| --- | --- |
| `src/pages/` | One component per page (`ProductPage.jsx` is the saree page) |
| `src/components/layout/` | Header and footer |
| `src/components/overlays/` | Bag, search, account, checkout, WhatsApp prompt |
| `src/components/collection/` | Filter sidebar and catalogue, banners, House Edit cards, Festive and Celebrations intros |
| `src/components/cards/` | Saree and ornament cards |
| `src/components/room/` | Styling Room teaser on the home page |
| `src/components/sakhi/` | Ask Sakhi button and drawer |
| `src/context/ShopContext.jsx` | Shared shop state: bag, wishlist, orders, open panel, toast |
| `src/context/shopperContext.js` | Tells Sakhi what the shopper is looking at |
| `src/data/catalog.js` | Sarees, ornaments, occasions, styling sets |
| `src/data/pages.js` | Collection page settings and navigation |
| `public/assets/site.css` | The site's stylesheet, unchanged from the live site. Sakhi uses it too |
| `public/stylist.html`, `public/assets/stylist.*` | Sakhi, kept as its own page and embedded in a frame, as on the live site |
| `public/img/` | Photography |
| `api/chat.js` | Vercel function for Sakhi's open conversation |
| `docs/` | Content inventory and raw catalogue |

## URLs and hosting

Pages keep their live addresses (`bridal.html`, `styling-room.html` and so on), so old links, search results and WhatsApp shares keep working. The build writes the app under each of those names, plus `404.html`, so refreshing any page works on GitHub Pages. The build uses relative paths, so the same `dist/` works at `/sopanamdrapes/` on GitHub Pages and at the root on Vercel.

`.github/workflows/deploy.yml` installs, lints, builds and publishes `dist/` to GitHub Pages on every push to `main`.

## Keep in step

- Sakhi has its own copy of the catalogue in `public/assets/stylist.js`. Change it whenever `src/data/catalog.js` changes.
- After changing any Sakhi file, bump `SAKHI_VERSION` in `src/components/sakhi/sakhiUrl.js` so browsers fetch the new version.

## Notes

- The photographs are AI-generated concept images. Replace them with real product photography before launch.
- To confirm with the client: whether the 10% look discount starts at 2 pieces, which occasion each saree belongs to, and one ornament per slot (the current site allows several).
