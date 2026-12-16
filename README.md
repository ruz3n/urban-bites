# Urban Bites

Urban Bites is a mobile-first restaurant ordering Progressive Web App (PWA) built with Angular 15 for a software engineering technical assessment. Urban Bites is the ordering platform: a customer browses five fictional sample restaurants, picks dishes from one restaurant's menu, builds a cart, and places a demo order for delivery or pickup.

> **Demo only.** The five restaurants are fictional sample data, not real businesses. No payment is taken, no order is sent to any restaurant, and there is no backend or user account. All data comes from local JSON files and the browser's `localStorage`.

## Features

- **Sample restaurants** – five fictional restaurants: Saathi Kitchen (24 dishes), Momo Mandala, Ember & Bun, Copper Pot Curry House and Chiya Chautari (56 dishes in 18 categories in total).
- **Home** – the original Urban Bites homepage, showing Saathi Kitchen's dishes: hero section, featured dishes and links into each menu category.
- **Restaurant directory** – `/restaurants` lists every restaurant with a link to its page and its menu.
- **Restaurant pages** – each restaurant has its own page with its featured dishes and categories.
- **Menus** – each restaurant has its own menu with text search and category filtering, showing only that restaurant's dishes. Search and category are kept in the URL (`?q=` and `?category=`), so filtered views can be shared and reloaded.
- **Dish details** – a page per dish under its restaurant, with description, price, vegetarian marker, quantity selector and "add to cart".
- **One restaurant per cart** – the cart only holds dishes from one restaurant. The cart service refuses a dish from another restaurant rather than mixing them.
- **Switching restaurants** – opening another restaurant while the cart has dishes asks "Switch restaurant?" first. Cancel keeps the cart and stays on the current page; "Switch restaurant" clears the cart and opens the new restaurant. With an empty cart, or for the cart's own restaurant, there is no prompt. Typed URLs, old links and back/forward navigation go through the same check.
- **Cart** – shows which restaurant the order is from; change quantities (up to 20 per dish) or remove dishes, with a live order summary. The cart is saved in `localStorage`, so it survives reloads. Dishes that are no longer available from the cart's restaurant are removed with a notice.
- **Checkout** – shows the restaurant being ordered from. Choose delivery (flat NPR 100 fee) or pickup (free) and enter contact details, with validation:
  - Name: 2–80 characters.
  - Phone: 10 digits starting with 97 or 98.
  - Delivery address: required for delivery only, up to 200 characters. Optional landmark or directions.
  - Order notes: optional, up to 300 characters.

  An order is refused if the cart's restaurant is unknown or the cart does not match it.
- **Order confirmation** – each placed order gets a reference in the form `UB-YYYYMMDD-XXXX` and a confirmation page at `/order/:reference`, which can be reloaded. Every order saves the restaurant it came from, and the confirmation page shows that saved restaurant. The 5 most recent orders are kept on the device, and orders from different restaurants can sit side by side.
- **Not found** – unknown URLs, restaurants, dishes and order references show a dedicated page.
- **Accessibility** – per-page titles, focus moved to the page heading on navigation, descriptive image alt text, labelled custom controls, an error summary on the checkout form and a keyboard-accessible switch-restaurant dialog.
- **Installable PWA** – web app manifest and Angular service worker (see [PWA](#pwa) below).

All prices are whole Nepalese rupees (NPR). No VAT or service charge is applied.

## Technology stack

| Area | Technology |
|---|---|
| Framework | Angular 15.2 (NgModules, lazy-loaded feature modules) |
| Language | TypeScript 4.9 |
| Reactive state | RxJS 7.8 |
| Forms | Angular Reactive Forms |
| Styling | SCSS with design tokens (custom properties); custom UI controls |
| PWA | `@angular/service-worker` and a web app manifest |
| Tests | Jasmine and Karma (Chrome) |

PrimeNG and PrimeIcons are listed in `package.json`, but the current UI does not use any PrimeNG components or icons.

## Architecture

```
src/
├── app/
│   ├── core/            App-wide logic, no UI
│   │   ├── config/      Mock business rules (delivery fee, quantity limit) and the
│   │   │                default restaurant
│   │   ├── models/      Restaurant, menu, cart and order types
│   │   ├── services/    RestaurantService, MenuService, CartService, OrderService,
│   │   │                RestaurantSwitchService
│   │   └── utils/       Search, validators, order references, summaries, load state,
│   │                    restaurant links
│   ├── features/        Lazy-loaded pages
│   │   ├── home/
│   │   ├── restaurants/ Restaurant directory, restaurant pages and route guards
│   │   ├── menu/        Menu list and dish details
│   │   ├── cart/
│   │   ├── checkout/    Checkout form and order confirmation
│   │   └── not-found/
│   ├── shared/          Reusable components (header, footer, food card, category nav,
│   │                    quantity stepper, cart indicator, order summary, toast,
│   │                    switch-restaurant dialog)
│   ├── dev/             Style-guide page, development builds only
│   └── testing/         Test fixtures
├── assets/
│   ├── data/
│   │   ├── restaurants.json  Sample restaurants
│   │   └── menu.json         Categories and dishes, each linked to a restaurant
│   ├── images/menu/     Dish photos, WebP, 400 px and 800 px wide
│   └── icons/           PWA icons
├── styles/              Global SCSS partials and design tokens
└── manifest.webmanifest
```

- **Routing:** all pages are lazy-loaded modules.
  - `/` – homepage.
  - `/restaurants` – restaurant directory.
  - `/restaurants/:restaurantId` – restaurant page.
  - `/restaurants/:restaurantId/menu` – that restaurant's menu.
  - `/restaurants/:restaurantId/menu/:itemId` – dish details. A dish that does not belong to that restaurant shows "Dish not found".
  - `/cart`, `/checkout` and `/order/:reference`.
  - Legacy links: `/menu` redirects to Saathi Kitchen's menu, keeping `?q=` and `?category=`; `/menu/:itemId` redirects to the dish under its own restaurant (unknown dishes show "Dish not found").
  - An unknown restaurant ID, or any other path, shows the not-found page.
- **Data:** `RestaurantService` loads `assets/data/restaurants.json` and `MenuService` loads `assets/data/menu.json` over `HttpClient`; both are cached for the session.
- **State:** `CartService` holds the cart as an RxJS stream and saves it to `localStorage` under `urban-bites.cart.v2` (the cart's restaurant and its lines). `OrderService` saves placed orders under `urban-bites.orders.v2`, each with a snapshot of its restaurant's ID and name, keeping the 5 most recent.
- **Older saved data:** a cart saved by the earlier single-restaurant version (`urban-bites.cart.v1`) is migrated once to a Saathi Kitchen cart with the same dishes and quantities. Old order history (`urban-bites.orders.v1`) has no restaurant information, so it is deleted rather than migrated.
- **Development-only route:** the `/style-guide` page is replaced with an empty route list in production builds through `fileReplacements` in `angular.json`.

## Requirements

- Node.js **18.20.8**
- npm **10.8.2**
- Google Chrome or Chromium, for running the unit tests

These are the versions the project was developed and verified with.

## Getting started

Install the exact dependency versions from `package-lock.json`:

```bash
npm ci
```

Start the development server at `http://localhost:4200/`:

```bash
npm start
```

The service worker is not enabled in the development server; see [PWA](#pwa).

## Tests

Run the unit tests in Chrome, watching for changes:

```bash
npm test
```

Run them once in headless Chrome, for example in CI:

```bash
npm test -- --watch=false --browsers=ChromeHeadless
```

If Karma cannot find Chrome, set the `CHROME_BIN` environment variable to the Chrome or Chromium executable.

## Production build

```bash
npm run build
```

This builds with the production configuration (the default) into `dist/urban-bites/`, including the service worker files.

## PWA

The production build is an installable PWA:

- **Manifest:** `src/manifest.webmanifest`, with app name, theme colours, standalone display and icons.
- **Service worker:** `ngsw-config.json` prefetches the app shell (HTML, JavaScript, CSS) and caches assets such as the menu data and images when first requested. Once a page has loaded, the app keeps working offline: browsing visited content, using the cart, and placing and viewing orders.

Limitations:

- The service worker only runs in production builds served over HTTPS or from `localhost`. It is off in `npm start`.
- Dish images and menu data are cached when first loaded, so images not yet viewed may be missing offline.
- The PWA icons and favicon are still the Angular defaults.
- Orders and the cart live only in this browser's `localStorage`. They are not synced across devices, and clearing site data removes them.
- When the app is hosted, the server must return `index.html` for deep links such as `/menu/...` so direct visits and reloads work.

## Image credits

The dish and hero photographs are from [Unsplash](https://unsplash.com) and are used under the [Unsplash License](https://unsplash.com/license). They were resized and cropped to WebP for this project.
