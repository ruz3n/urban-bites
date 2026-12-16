# Urban Bites

Urban Bites is a mobile-first restaurant ordering Progressive Web App (PWA) built with Angular 15 for a software engineering technical assessment. It lets a customer browse a menu of Nepali favourites and café classics, build a cart, and place a demo order for delivery or pickup.

> **Demo only.** This is not a real restaurant. No payment is taken, no order is sent anywhere, and there is no backend. All data comes from a local JSON file and the browser's `localStorage`.

## Features

- **Home** – hero section, featured dishes and links into each menu category.
- **Menu** – 24 dishes in 6 categories (Momo, Small Plates, Mains, Burgers & Wraps, Desserts, Drinks), with text search and category filtering. Search and category are kept in the URL (`?q=` and `?category=`), so filtered views can be shared and reloaded.
- **Dish details** – a page per dish (`/menu/:itemId`) with description, price, vegetarian marker, quantity selector and "add to cart".
- **Cart** – change quantities (up to 20 per dish) or remove dishes, with a live order summary. The cart is saved in `localStorage`, so it survives reloads. Dishes that are no longer on the menu are removed with a notice.
- **Checkout** – choose delivery (flat NPR 100 fee) or pickup (free) and enter contact details, with validation:
  - Name: 2–80 characters.
  - Phone: 10 digits starting with 97 or 98.
  - Delivery address: required for delivery only, up to 200 characters. Optional landmark or directions.
  - Order notes: optional, up to 300 characters.
- **Order confirmation** – each placed order gets a reference in the form `UB-YYYYMMDD-XXXX` and a confirmation page at `/order/:reference`, which can be reloaded. The 5 most recent orders are kept on the device.
- **Not found** – unknown URLs and unknown order references show a dedicated page.
- **Accessibility** – per-page titles, focus moved to the page heading on navigation, descriptive image alt text, labelled custom controls and an error summary on the checkout form.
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
│   │   ├── config/      Mock business rules (delivery fee, quantity limit)
│   │   ├── models/      Menu, cart and order types
│   │   ├── services/    MenuService, CartService, OrderService
│   │   └── utils/       Search, validators, order references, summaries, load state
│   ├── features/        Lazy-loaded pages
│   │   ├── home/
│   │   ├── menu/        Menu list and dish details
│   │   ├── cart/
│   │   ├── checkout/    Checkout form and order confirmation
│   │   └── not-found/
│   ├── shared/          Reusable components (header, footer, food card, category nav,
│   │                    quantity stepper, cart indicator, order summary, toast)
│   ├── dev/             Style-guide page, development builds only
│   └── testing/         Test fixtures
├── assets/
│   ├── data/menu.json   Menu data (categories and dishes)
│   ├── images/menu/     Dish photos, WebP, 400 px and 800 px wide
│   └── icons/           PWA icons
├── styles/              Global SCSS partials and design tokens
└── manifest.webmanifest
```

- **Routing:** `/`, `/menu`, `/menu/:itemId`, `/cart`, `/checkout` and `/order/:reference` are lazy-loaded modules. Any other path shows the not-found page.
- **Data:** `MenuService` loads `assets/data/menu.json` over `HttpClient` and caches it for the session.
- **State:** `CartService` holds the cart as an RxJS stream and saves it to `localStorage` (`urban-bites.cart.v1`). `OrderService` saves placed orders to `localStorage` (`urban-bites.orders.v1`).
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
