# Balong design decisions (first written Dec 27, 2026)

The initial design choices; the owner may revise them at any time. Later work follows this file.

## Current direction (Jan 2, 2027)

The home page was rebuilt from scratch in PR #15 following
[Revolut's DESIGN.md](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/revolut/DESIGN.md)
from awesome-design-md (MIT): full black blocks meeting white, no shadows or gradients, pill buttons,
Inter as the typeface, and color only from the stocks and USDC. Every other page is being redesigned
to the same DESIGN.md so the site reads as one product. For each page, real websites are used as
references by looking at them only (no code, text, logos or images are taken); the references and
what was taken from each are recorded below as each page lands.

### Swap page (Jan 3, 2027)

- Black band: the stock name as a large heading, pill buttons to switch stock, then one rounded panel in
  the stock's color holding the big price, change and freshness pills on the left and the working swap
  card (white, flat) on the right. A stale or missing price shows as a black alert inside the panel.
- White band: the price chart drawn as a single line with no fill, then the facts as a strip of figures
  split by thin lines (four across on desktop, two on tablets, one on phones).
- Black band: every tradable token as a plain table with thin row lines and pill Buy and Sell buttons;
  the selected token carries a "Selected" tag in its stock's color. Phones get stacked rows.
- References, looked at only: app.uniswap.org (the swap as the main object of the page) and
  app.uniswap.org/explore (a row of figures split by thin lines, a plain token table).
  robinhood.com and kraken.com were wanted as references but could not be opened.

### History page (Jan 3, 2027)

- Black band: "Your history" as a large heading, the wallet and where the list comes from as pill labels,
  then the four totals (swaps, swapped, fees, pool moves) as big figures split by thin lines.
- White band: pill filters with counts, then each day as a heading over a thick rule, and each trade as
  a plain row with a thin line under it that opens to show the details. Empty, error and "connect a
  wallet" states are one flat grey panel with a pill button.
- References, looked at only: app.uniswap.org/explore/transactions (one plain row per trade) and
  app.uniswap.org/explore (the row of figures).

### Shared parts: menu, wallet window, footer, 404 (Jan 3, 2027)

- The landing styles now reach the whole screen on every page that uses them (scoped to
  `body:has([data-landing])`), so the header, footer and wallet window match each page's bands.
- Menu: a solid bar with a thin line under it, plain text links, and the current page on a filled pill
  that slides between links (no glow, no shadow). Phones keep the pill of links at the bottom, flat.
- Network chip and wallet button are 40px pills; the connected wallet shows a flat colored dot and a
  flat menu with a thin border and pill rows.
- Wallet window: a flat white card with no shadow, a bold tight title, a round close button, and each
  wallet as a grey pill row with a round icon (MetaMask's own fox for MetaMask).
- Footer: the logo, the page links plus the source code, then the fine print under a thin line.
- 404 page: a black band with a large heading and two pill buttons, instead of the framework default.
- References, looked at only: app.uniswap.org (its top bar and its "Connect a wallet" window, a short
  list of wallet rows) and the footer of app.uniswap.org (a short row of links over small print).

The sections after this one describe the original (pre-redesign) system. Only the `/mode` redirect and
pages without `data-landing` would still show it; every page a visitor reaches now uses the new look.

## Big idea (original)
"Balong" means fish pond in Sundanese. The product is one shared liquidity pool where many tokenized
stocks "swim". So the visual language was calm pond water: moss green, ripples, and one koi yellow
accent used sparingly. The aim: calm and trustworthy like a broker app, not busy like a crypto DEX.
Clearly different from Stampudu and from the references (xStocks dark + teal, Ondo black and white,
Uniswap pink).

## References (inspiration only; no logos, text or images copied)
- https://app.uniswap.org/swap: swap card shape: stacked Pay/Receive boxes, a flip button in the middle, one wide action button below.
- https://xstocks.fi: how to show a list of tokenized stocks (symbol + name + issuer), an institutional feel.
- https://ondo.finance/ondo-stocks: a clean hero with one big sentence, a simple comparison table, lots of white space.
- 21st.dev "Swap Ticket" (see components): rate + slippage rows under the card.

## Palette (light, one theme; the hero uses "deep")
| Token | Hex | Used for |
|---|---|---|
| mist (background) | #F3F6F2 | page background |
| surface | #FFFFFF | cards, inputs |
| line | #D9E3DC | borders, dividers |
| ink | #11302C | main text |
| ink-soft | #5B716B | secondary text |
| moss (primary) | #1D6B57 | main buttons, links, focus (hover moss-dark #155444) |
| foam (primary tint) | #D7EAE2 | chip backgrounds, selected rows |
| koi (accent) | #E9A23B | small highlights only: the "Demo mode" label, key numbers |
| deep (hero) | #0E2B27 | hero background; text on it deep-text #E8F1EC |
| gain | #1E8A5A | price up |
| loss | #C2453D | price down, errors |

Contrast: moss on white about 6:1, ink on mist above 12:1.

## Typography (original)
- One family: **Schibsted Grotesk** (self-hosted through @fontsource, so the build needs no Google Fonts).
- Weights: 400 body, 500 labels/buttons, 600–700 headings. Numbers always use `tabular-nums`.
- Scale: 13 / 15 / 17 / 20 / 26 / 36 / 52 px. Hero heading 52 px (36 px on phones), line-height 1.05.
- No all-caps labels, no monospace numbers.

## Shape and spacing
- 4 px spacing base; 96 px between sections on desktop, 64 px on phones.
- Layered radii: large cards 24 px (`radius-card`), input boxes inside cards 16 px (`radius-box`), buttons 14 px (`radius-button`), chips/pills fully round.
- Shadow only on the swap card (one soft dark green shadow at 8% opacity); other cards use a line border.
- Max content width 1120 px; swap card 440 px.

## Base components
- Main button: moss background, white text, 52 px tall in the swap card, 40 px elsewhere. Secondary button: line border, white background.
- Amount input: 32 px numbers, no border of its own (the box has it), placeholder "0".
- Token chip: white pill with a round icon + symbol + arrow.
- Card: surface background, 1 px line border, radius 24.
- "Demo mode" label: koi-light pill (#FBEBD0) with koi-dark text (#7A4E0E).

## Sections and component sources (original rule: each section takes its component from a component site, recolored to the palette)

| Section | Component | Source | License | How used |
|---|---|---|---|---|
| Water ripple in the hero | Ripple | Magic UI https://magicui.design/docs/components/ripple | MIT | code copied from the official repo (github magicuidesign/magicui), colors foam/moss |
| Pool: USDC in the middle, stocks orbiting | Orbiting Circles | Magic UI https://magicui.design/docs/components/orbiting-circles | MIT | code copied, contents replaced with stock chips |
| Running stock price ribbon | Marquee | Magic UI https://magicui.design/docs/components/marquee | MIT | code copied |
| Price item in the ribbon | Ticker | Kibo UI https://www.kibo-ui.com/components/ticker | MIT | code copied, Avatar replaced with our own icon |
| Swap card | Swap Ticket | 21st.dev https://21st.dev/@ssychui/components/swap-ticket | MIT | the source needs a 21st account (not signed in), so it was rebuilt following its shape |
| Light beam on the swap card while computing | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | code copied |
| Pool stats | Number Ticker | Magic UI https://magicui.design/docs/components/number-ticker | MIT | code copied |
| Network chip (Sepolia) in the header | Chain Selector | GizmoLab UI https://ui.gizmolab.io/components/chain-selector | unclear (the site says "all rights reserved") | shape followed only, own code |
| Stock card per issuer ("Every issuer, side by side") | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | code copied, colors moss/koi/foam on a white surface |
| "Demo mode" banner | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | shape followed (a light version) |
| "One pool, every stock" diagram (USDC to pool to 6 stock tokens) | Animated Beam | Magic UI https://magicui.design/docs/components/animated-beam | MIT | code copied, moss to koi line (feature 2) |
| USDC share ring on the "Pool right now" card | Animated Circular Progress Bar | Magic UI https://magicui.design/docs/components/animated-circular-progress-bar | MIT | code copied, the number inside is hidden from screen readers (the wrapper has the label) (feature 2) |
| "Pool right now" card | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | reused from the issuer card (feature 2) |
| Status of each token in "The official list" (Tradable, Being checked, Refused, Look-alike, etc.) | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | code copied, colors foam/koi-light/loss, the dot pulses only when motion is allowed (feature 3) |
| Issuer filter (All issuers / Ondo / xStocks) | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | code copied and trimmed into toggle buttons with aria-pressed and counts (feature 3) |
| Sortable official list table (wide screens); stacked cards on phones | Table | Kibo UI https://www.kibo-ui.com/components/table | MIT | shape followed only (clickable headers, sort arrows), because its code needs TanStack Table and Jotai (feature 3) |
| Issuer picker in the swap card (stock first, then issuer, with each issuer's pool contents) | Choicebox | Kibo UI https://www.kibo-ui.com/components/choicebox | MIT | shape followed only (radio cards), written with native radios because its code needs Radix and shadcn (feature 4) |
| "Every issuer, side by side" cards now from pool data and the official list | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | reused, plus a share bar per issuer (feature 4) |
| Status of each issuer token (Tradable, Look-alike, Paused) on the issuer card | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | reused from feature 3 (feature 4) |
| Gap warnings (a confirmed issuer not in the pool yet, one stock on two feeds) and an all-clear | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | code copied and trimmed: no close button (so no Radix/shadcn Button), two tones koi-light and foam (feature 4) |
| "Latest prices" section: one card per stock, latest feed price | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | reused; card holds a status label, price, small chart, price age (feature 5) |
| Price counting to each new round's value | Number Ticker | Magic UI https://magicui.design/docs/components/number-ticker | MIT | reused, starting from the first price so it doesn't count up from 0 (feature 5) |
| Up/down percent arrow on price cards and the ribbon | Ticker (price change part) | Kibo UI https://www.kibo-ui.com/components/ticker | MIT | reused from the price ribbon (feature 5) |
| Fresh / Getting old / Too old / No price label | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | reused (feature 5) |
| Price too old, swaps paused warning | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | reused, koi-light tone (feature 5) |
| Small price chart and price age bar | (not from a component site) | own | - | plain SVG/HTML in palette colors, because the sites above have no sparkline without an extra chart library (feature 5) |
| Running price ribbon now reads feed prices from the pool | Marquee + Ticker | Magic UI / Kibo UI (links above) | MIT | reused, numbers now from the feeds instead of fixed values (feature 5) |
| "Add liquidity, share the fees": Add / Withdraw tabs | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | reused as tabs (role tab, aria-selected) (feature 6) |
| Token to add (USDC or a stock token, with balances) | Choicebox | Kibo UI https://www.kibo-ui.com/components/choicebox | MIT | shape followed only, native radios as in the swap card (feature 6) |
| 25% / 50% / 75% / All quick buttons when withdrawing | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | reused (feature 6) |
| "Your position" card with animated values | Magic Card + Number Ticker | Magic UI https://magicui.design/docs/components/magic-card , https://magicui.design/docs/components/number-ticker | MIT | reused (feature 6) |
| "Your activity (this visit)" list | Animated List | Magic UI https://magicui.design/docs/components/animated-list | MIT | code copied, as ul/li, newest first, all shown at once when motion is reduced (feature 6) |
| Light beam on the liquidity card while processing | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | reused (feature 6) |
| "Connect wallet" button and wallet picker dialog (wallet list with icons, entry animation, safety note) | Connect Wallet Modal | 21st.dev (Ravi Katiyar) https://21st.dev/community/components/ravikatiyar162/connect-wallet-modal | unclear (code needs an account) | shape followed only, own code with motion/react; moss/koi colors; a bottom sheet on phones (feature 7) |
| Wallet address chip in the header with a menu (copy address, switch network, disconnect) | Chain Selector | GizmoLab UI https://ui.gizmolab.io/components/chain-selector | unclear | shape followed only, like the network chip beside it; a color dot from the address; becomes a koi "Wrong network" chip on the wrong network (feature 7) |
| Light beam on the swap and liquidity cards while the wallet works | Border Beam | Magic UI https://magicui.design/docs/components/border-beam | MIT | reused; the wallet step text ("Allow the pool…", "Confirm…") shows under the button (feature 7) |
| Overview / Swap page menu (in the header on wide screens, floating at the bottom on phones) | Tubelight Navbar | 21st.dev (Ayushmaan Singh) https://21st.dev/@ayushmxxn/components/tubelight-navbar | MIT (full code needs an account) | shape followed only: a pill with a koi light over the active tab that slides, own code with motion/react; no motion when reduced motion is asked (feature 8) |
| Swap page header: stock name, large price, change, Fresh label, old price warning | Number Ticker + Ticker + Status + Banner | Magic UI / Kibo UI (links above) | MIT | reused (feature 8) |
| Price chart per round with "Last 12 rounds" / "All rounds", points readable by touch or arrow keys | Area Chart - Interactive | shadcn/ui https://ui.shadcn.com/charts/area | MIT | shape followed only (gradient area, dashed guides, range picker, tooltip), written as plain SVG without Recharts; width measured so text stays readable on phones (feature 8) |
| "About TSLAx" card (feed, latest round, price age, pool contents, contract address, issuer, official list status) | Magic Card | Magic UI https://magicui.design/docs/components/magic-card | MIT | reused (feature 8) |
| "Every tradable token" list with Buy / Sell per row, sortable; cards on phones | Table | Kibo UI https://www.kibo-ui.com/components/table | MIT | shape followed only, like the official list table in feature 3 (feature 8) |
| Swap card on the right, sticky while scrolling | Swap Ticket | 21st.dev (link above) | MIT | reused, now follows the token and side in the page address (`?token=…&side=buy` or `side=sell`) (feature 8) |
| Page menu now has a History tab | Tubelight Navbar | 21st.dev (Ayushmaan Singh) https://21st.dev/@ayushmxxn/components/tubelight-navbar | MIT (full code needs an account) | reused, a third tab with a clock icon; tighter tab spacing on phones so it fits at 390 (feature 9) |
| "Your history" page: four summary cards (Swaps, Swapped, Fees paid, Pool moves) | Magic Card + Number Ticker | Magic UI https://magicui.design/docs/components/magic-card , https://magicui.design/docs/components/number-ticker | MIT | reused (feature 9) |
| All / Buys / Sells / Pool moves filters with counts | Pill | Kibo UI https://www.kibo-ui.com/components/pill | MIT | reused as filter buttons (aria-pressed) (feature 9) |
| Transactions grouped by day (Today, Yesterday, date), group headers with a colored dot and item count | List | Kibo UI https://www.kibo-ui.com/components/list | MIT | shape followed only; the original needs dnd-kit for dragging, not needed here, so written plainly; each row expands (details) (feature 9) |
| Transaction time in "your time" and UTC side by side | Relative Time | Kibo UI https://www.kibo-ui.com/components/relative-time | MIT | shape followed only (zone label left, date and time right), written with Intl.DateTimeFormat (feature 9) |
| Confirmed / This visit / Sample row labels, and the data source (From the chain / Saved history / Sample wallet) | Status | Kibo UI https://www.kibo-ui.com/components/status | MIT | reused (feature 9) |
| Demo mode note and the warning when saving history fails | Banner | Kibo UI https://www.kibo-ui.com/components/banner | MIT | reused, foam and koi-light tones (feature 9) |

## Technical notes
- 21st.dev, magicui.design and kibo-ui.com can't be opened from the build server's shell; Magic UI and Kibo code came from their official GitHub repos.
- Layouts are checked at desktop (1440) and phone (390) widths.
- The interface language is English everywhere, including the "Demo mode" label.
