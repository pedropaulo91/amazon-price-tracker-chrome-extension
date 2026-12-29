# Price Tracker - Amazon BR

**English** | [Português](README.pt-BR.md)

A Chrome/Edge extension that tracks product prices on Amazon.com.br and notifies you when they drop. Everything runs in the browser: no server, no account, no dependencies.

The extension targets Brazilian shoppers, so its interface is in Portuguese.

## Features

- Track any number of Amazon.com.br products from the extension popup.
- Get a browser notification when a price drops by at least R$ 1.00 since the previous check.
- See products that are R$ 1.00 or more below the price you added them at highlighted in their own column, on the left of the popup, with the original price, current price and percentage. Products with the biggest percentage discounts come first.
- Search tracked products by name; the list filters as you type, ignoring case and accents.
- See on the extension icon how many products currently have a price drop.
- Choose a check interval per product: 15, 30, 45 or 60 minutes.
- Compare the current price with the price when you started tracking and the lowest price seen.

## Installation

1. Clone or download this repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the project folder.

## Usage

1. Open a product page on Amazon.com.br.
2. Click the extension icon, then **Monitorar este produto** (track this product).
3. Keep the browser open. Prices are checked in the background, or on demand with **Verificar agora** (check now).

## How it works

```mermaid
flowchart LR
    A[Alarm every 15 min] --> B[Select products due for a check]
    B --> C[Fetch product page]
    C --> D[Extract price from HTML]
    D --> E[Record result in local storage]
    E --> F{Dropped R$ 1.00+ since last check?}
    F -- Yes --> G[Notify]
    E --> I{R$ 1.00+ below the added price?}
    I -- Yes --> J[Highlight in the popup]
```

### Technical decisions

- **No server.** Products and price history live in `chrome.storage.local`.
- **No build step.** Plain JavaScript ES modules on Manifest V3, loaded directly by the browser.
- **Regex-based price parsing.** Service workers have no `DOMParser`, so the parser works on plain text. The popup and the background worker share the same code and read the same price.
- **One alarm, many intervals.** A single 15-minute alarm wakes the service worker, which checks only the products whose own interval has elapsed.
- **Spaced requests.** Products are fetched one at a time, 3 seconds apart, to avoid bursts of traffic.
- **Pure business rules.** Deciding whether a price dropped or a check is due involves no browser APIs, so that logic can run directly in Node.
- **Derived badge count.** The number on the icon is recalculated from the stored products instead of being stored, so it cannot drift out of sync.

### Project structure

```
src/
  shared/       business rules, storage, price parser, formatting
  background/   service worker, price checks, notifications, icon badge
  popup/        user interface
tests/          Vitest suite, mirroring src/
```

See [AGENTS.md](AGENTS.md) (in Portuguese) for a detailed description of the modules and conventions.

## Privacy

The extension has no server of its own and collects no analytics. Your data stays in your browser, and requests go only to Amazon. Product pages are fetched with your existing Amazon cookies, as in a normal visit.

## Known limitations

- Prices are read from the page HTML, so a change to Amazon's layout may break the parser.
- Amazon may answer with a captcha. The product is then retried in a later check.
- The tracked price is the one highlighted on the page, which is often the Pix (instant payment) price.
- Prices are only checked while the browser is open.

## License

[MIT](LICENSE)
