# Oliva Trattoria

**Restaurant ordering and reservation system · Final project documentation**\
Application revision [`1e24062`](https://github.com/fl1034/web/commit/1e24062c3c8bbea04f588c22d5f44904ca1c1f41) · Reviewed 9 December 2026 · [Live restaurant](https://oliva-trattoria.fl1034nk.workers.dev/) · [GitHub Pages entry](https://fl1034.github.io/web/)

## Executive summary

Oliva Trattoria serves one restaurant and three audiences. A visitor can discover the restaurant, browse 34 photographed dishes across six categories and check seating availability. A customer can place a pickup order, follow its progress, book a table and manage their contact details. Staff can work from one service dashboard to change the menu, process orders and manage the dining room. Ordering and booking are independent. A guest can reserve dinner without buying food, and a pickup order consumes no table capacity.

**One application connects the dining room, kitchen and customer.** Node.js and Express supply the application structure. Express handles each request, looks up the session, applies the rules for that route and passes the result to an EJS template. EJS renders the HTML that the browser displays. The public homepage introduces the restaurant, customer pages use forms and receipts, and staff pages use a separate dashboard layout. All three read the same restaurant records. A price change made by staff affects the next checkout review, and an order marked ready becomes visible to the customer when they refresh their receipt. [Application routes](../app.js) · [Guest views](../views/guest) · [Staff views](../views/staff)

**The live site has a clear division of responsibilities.** GitHub stores the source, GitHub Actions tests and releases it, and GitHub Pages forwards visitors to the live site. Cloudflare Workers executes the Express application and serves the site’s assets. Hyperdrive maintains connections from the Worker to Neon, the separately hosted PostgreSQL database that holds accounts, sessions, menu items, carts, orders and reservations. A Cloudflare Durable Object handles Argon2id password operations. A developer can run the same routes locally with Node.js and an embedded PostgreSQL engine, PGlite. This gives a presenter a self-contained copy with its own menu and accounts. [Deployment configuration](../wrangler.jsonc) · [Local database selection](../node-database.js)

**The design protects the two commitments a restaurant makes to a customer.** For a pickup order, the server checks the current cart, saves the agreed prices and contact details, and empties the cart in one database transaction. Two clicks on the same checkout produce one receipt. For a reservation, the server checks capacity again when the guest confirms. Concurrent requests must take turns assigning tables, so the last suitable table can go to only one party for an overlapping time. A decline from the optional payment simulator preserves the cart for another attempt. The simulator collects no card details or money. [Checkout](../routes/orders.js) · [Table assignment](../routes/reservations.js)

**Delivery and evidence.** All seven product objectives and twelve acceptance scenarios from the detailed proposal are traced below to a screen, enforcement point and verification method. The 19 automated workflow tests passed for this review. Earlier live checks used two independent customer sessions and a staff session. The final implementation differs from some wireframe fields and the proposed database layout. The separate prototype submission was skipped by direction, and course presentation and individual contributions require team evidence. [Workflow suite](../test/workflows.test.js) · [Release run](https://github.com/fl1034/web/actions/runs/48231916887)

**Guide navigation** · [Architecture](#deployment-architecture) · [Database dictionary](#table-and-field-dictionary) · [Requirements](#product-requirements-and-evidence) · [Acceptance checks](#acceptance-checks) · [Screenshots](#screens-from-the-final-application) · [Setup](#installation-configuration-and-release) · [Demonstration](#demonstration-walkthrough)

## Deployment architecture

![Deployment and runtime diagram. Actions deploys and verifies the Worker before publishing the Pages redirect. Browser requests go to the Worker, then through Hyperdrive to Neon. A separate Durable Object computes password hashes.](figures/architecture.svg)

**How a search travels.** A visitor can open `/web/menu?q=pesto` at the Pages address. The static redirect preserves the path, query and fragment with JavaScript and sends the browser to `/menu?q=pesto` on the Worker. Express reads `q` and the optional `category`. Its menu query joins dishes to active categories, matches dish names case-insensitively and passes the rows to EJS. The response contains the matching dish cards. The Worker route also accepts a direct visit or a plain HTML form submission. With JavaScript disabled, the Pages fallback opens the Worker homepage. [Redirect and release checks](../worker/pages.mjs) · [Menu query](../routes/menu.js) · [Menu template](../views/menu.ejs)

| Component | Technology and responsibility | Boundary |
| --- | --- | --- |
| Build and release | GitHub Actions, Node.js 24, npm and Wrangler install locked dependencies, run tests, build templates and assets, and deploy. | The Actions secret authorizes the Cloudflare deployment. The workflow verifies four live pages before publishing the Pages redirect. |
| Web runtime | Cloudflare Workers with Node.js compatibility and an HTTP adapter hosts the Express app. EJS templates are precompiled at build time. | Each dynamic request uses the same route definitions as local Node. Static photos, scripts, styles, fonts and icons ship as Worker assets. |
| Database connection | The Worker’s `pg` adapter opens a request-local pool with a maximum of two connections. Hyperdrive provides managed pooling to the origin. | A request context keeps queries on the correct adapter. A transaction reserves one client until commit or rollback. The request pool closes after the response. |
| Durable data | Neon runs PostgreSQL for the live deployment. | Database credentials belong to the Hyperdrive configuration. Query caching is disabled for this setup so checks of carts, sessions and bookings use current records. |
| Password work | The Worker delegates hashing and verification to a `PasswordHasher` Durable Object using `@noble/hashes`. Local Node uses native `argon2`. | The resulting Argon2id hash is stored with the account in PostgreSQL. The Durable Object performs computation and keeps no account or restaurant records. |
| Local runtime | Node starts an Express HTTP server. PGlite stores data under `.data/` by default. Setting `DATABASE_URL` selects PostgreSQL through `pg`. | The route, validation and template code is shared. The launch, template-loading, password and database adapters vary by runtime. |

[Release workflow](../.github/workflows/publish.yml) · [Worker entry](../worker/index.mjs) · [Build](../worker/build.js) · [Request database](../worker/database.mjs) · [Password hasher](../worker/password-hasher.mjs) · [Node entry](../server.js)

## Application components

| Component | What it owns | How it works with the rest of the system |
| --- | --- | --- |
| Presentation | EJS templates, semantic HTML forms, custom CSS, local photography, DM Sans, Playfair Display, Barlow Condensed and Lucide icons. | The guest and staff layouts receive server-prepared data. Small browser scripts enhance the gallery, scroll effects, steppers, validation and review prompts. [Guest layout](../views/site.ejs) · [Staff layout](../views/admin.ejs) · [Assets](../public) |
| Accounts | Registration, login, logout, customer contact details and session creation. | Public registration creates a customer. Login creates a seven-day database session and can resume a saved dish or seating. Profile changes affect future pickup contact snapshots. [Accounts](../routes/accounts.js) |
| Request checks | Session lookup, CSRF verification, scalar input checks, record ID validation, sign-in and staff permissions. | The same middleware protects direct requests and form submissions. Customer history queries use the signed-in user ID. The staff routes require the database-backed admin flag. [Middleware](../middleware.js) · [Route order](../app.js) |
| Catalogue | Public landing page, category chips, dish-name search, item detail and menu availability. | The catalogue reads dishes and categories managed in the staff workspace. Inactive categories disappear from public browsing. An unavailable dish in an active category can still be viewed with ordering disabled. [Menu routes](../routes/menu.js) |
| Cart and orders | Pending signed-out additions, persistent cart, reviews, checkout, simulated payment, order receipts. | The module reads current catalogue rows and writes an order snapshot. The account and staff modules display that snapshot and show the current payment state, including any simulated refund. [Orders](../routes/orders.js) · [Customer receipts](../views/guest/account.ejs) |
| Reservations | Local service times, availability, confirmation, assignment and customer cancellation. | Luxon converts restaurant-local selections into timestamped bookings. The route checks staff-managed table capacity and current confirmed bookings. [Reservations](../routes/reservations.js) · [Service rules](../restaurant.js) |
| Staff operations | A service overview, order and reservation queues, record details, category and dish editors, table management. | Staff actions update the same records guest pages read. The dashboard computes its figures from orders, bookings and tables for the restaurant’s local date. [Staff actions](../routes/admin.js) · [Dashboard queries and metrics](../staff-dashboard.js) |
| Storage | Idempotent schema setup, menu and table seeds, query helpers and transactions. | Startup checks a schema marker. A PostgreSQL advisory transaction lock coordinates initialization, and named menu updates prevent reseeding on later launches. [Schema](../db.js) · [Seed data](../menu-seed.js) · [Transactions](../postgres.js) |

The route handlers contain most workflow rules and their SQL. Shared functions handle money, time, status transitions and input checks. For example, changing what a receipt displays starts in the account template. Changing when an order may be cancelled starts in the shared status rules and the staff write handler. [Shared rules](../restaurant.js) · [Validation](../validation.js) · [Staff actions](../routes/admin.js)

## Pickup orders and payments

1. **Choose a dish.** The menu provides a quick add. The detail page accepts a quantity. If the customer is signed out, the server saves the selected dish and quantity for one hour under a random token associated with that browser. Login or registration consumes the token once and merges the selection into the customer’s cart after checking availability and the quantity limit again.
2. **Review the cart.** One row per customer and dish stores a quantity from 1 to 99. Updating to zero or using **Remove** deletes the row. The server computes each line as quantity × current unit price and sums the lines in integer CAD cents. A cart revision changes after an edit. The review signature includes that revision, each dish’s ID and name, quantity, price, and dish/category availability.
3. **Confirm the reviewed version.** The checkout transaction locks the customer row. It first looks for an order from that customer with the submitted review signature. A retry returns that receipt. A new request reloads and locks the cart’s source rows, compares the signature and checks availability. A stale form requires a fresh review. The server calculates the total itself.
4. **Store the purchase.** A successful checkout creates a `placed` order with its number, contact name and phone, note, payment state, total and a snapshot of each item’s name, quantity and unit price. The same transaction clears the cart and increments its revision. Failure rolls back the writes. A later price or profile edit cannot rewrite the purchase.
5. **Track the order.** Staff open the ticket to see the contact, note and purchased items. Saving an allowed change checks the status previously observed by the staff member. The customer sees the new status by refreshing **Account → Pickup orders**. Completed and cancelled orders are terminal. [Cart and checkout](../routes/orders.js) · [Status transitions](../restaurant.js) · [Staff updates](../routes/admin.js)

| Checkout choice or staff action | Result visible to the guest | Stored result |
| --- | --- | --- |
| Pay at pickup | A receipt identifies the amount due at pickup. | Order created with `pickup`. |
| Test payment · approved | Receipt shows a simulated payment. | Order created with `demo_paid`. |
| Test payment · declined | Checkout shows a decline, retains the note in the form and leaves the cart available for retry. | HTTP 402. The request creates no order. |
| Staff cancels a placed or confirmed order | The guest sees a cancellation. If the test payment had been approved, the receipt shows a simulated refund. | Status becomes `cancelled`. A `demo_paid` payment becomes `demo_refunded`. |

**Kitchen sequence**  `placed → confirmed → preparing → ready → completed`. Cancellation is available to staff from `placed` or `confirmed`. The customer can follow progress and cancel an eligible table booking from their account. Staff manage pickup cancellations. [Receipt and progress display](../views/guest/account.ejs) · [Staff ticket](../views/staff/record.ejs)

## Reservations and capacity

Guests can search without signing in. They choose a date and party size of 1–8. The server offers future starts every half hour from 11:00 through 20:30 in the restaurant timezone, with a fixed 90-minute seating. The time shown is the **start** of the seating. A party choosing the final 20:30 slot can occupy its table until 22:00. The six initial tables seat 2, 2, 4, 4, 6 and 8 guests. Staff can change this inventory. [Seating schedule](../restaurant.js) · [Initial table plan](../db.js)

![Seating timeline for one table. A confirmed 18:00–19:30 booking conflicts with an 18:30 start. A 19:30 start fits exactly.](figures/seating-timeline.svg)

**Search and confirmation happen at different times.** Search shows a slot if at least one active table can seat the party for the full interval. Selecting it carries the date, party size and start through sign-in. On confirmation, the server takes a bookings-table lock, checks for an earlier submission of the same request, and searches again. It assigns the smallest suitable available table, using table ID as the tie-breaker. If another guest took the last table, the request returns an availability error. A repeat submission of the original successful form returns its booking number. [Availability query and confirmation transaction](../routes/reservations.js)

**A cancellation releases capacity.** Only confirmed bookings block a table. A guest can cancel their own future confirmed booking. Staff can cancel a confirmed booking or mark it completed or no-show after the scheduled end. When staff lower a table’s capacity or deactivate it, the update takes the same bookings lock and checks for confirmed assignments still in progress or in the future. This keeps a table edit from invalidating an existing booking. [Guest cancellation](../routes/reservations.js) · [Staff booking and table checks](../routes/admin.js)

## Staff reporting and access

The service overview answers four operational questions. **Orders today** counts all orders placed on the restaurant’s local date, including later cancellations. **Active orders** counts tickets across dates until completion or cancellation. **Reservations today** counts bookings starting today except cancelled ones. **Guests booked today** sums the party sizes of those same bookings. Each metric links to its matching records so staff can explain the number they see. [Dashboard model](../staff-dashboard.js) · [Overview template](../views/staff/overview.ejs)

![Staff dashboard with one active pickup ticket, a seven-day order volume chart, six tables and one upcoming arrival.](figures/dashboard.webp)

The seven-day chart counts orders by placement date. Its bars open that day’s list. The dining-room tiles show which active tables are occupied by a confirmed seating **now**. Upcoming arrivals can include tomorrow’s bookings even when today’s reservation metric is zero, as in this screenshot. The order and reservation lists support date, status and customer-name or record-number filtering. Selecting a row opens its detail and the permitted next actions. [Dashboard filters](../staff-dashboard.js) · [Staff workspace](../views/admin.ejs)

**Identity and validation.** Account forms use the same validation module in the browser and on the server. Registration checks name, phone, email, password length and confirmation. The server trims and lowercases email, and a unique database constraint handles simultaneous registrations. Password hashes use Argon2id and a salt. The browser receives an opaque session cookie. Middleware checks the session’s expiry and account at request time. Cookies use HTTP-only and SameSite=Lax settings, with Secure enabled in production mode. State-changing forms carry a CSRF token checked against the browser cookie. Logout deletes the session. Login and registration share a limit of 40 attempts per client address per ten minutes within a running process or Worker isolate. [Account validation](../public/account-validation.js) · [Account handlers](../routes/accounts.js) · [Middleware](../middleware.js)

## Final database structure

The application creates ten PostgreSQL tables. In the dictionary, **PK** identifies a primary key, **FK** a foreign key and **UQ** a uniqueness rule. `serial` generates an integer identifier, `timestamptz` stores an instant in time, and `jsonb` stores structured JSON. Prices and totals use integer CAD cents. All columns are listed below, including fields added by startup migrations. [Authoritative schema and migrations](../db.js)

![Database relationship diagram. Users own sessions, orders, cart lines and bookings. Dishes belong to categories and appear in cart and pending-add rows. Bookings reference dining tables.](figures/relationships.svg)

The distinction between **live references** and **purchase snapshots** matters. A cart references a current dish, so a menu edit changes what its owner must review. An order embeds the purchased item names, quantities and prices. Staff and guest receipts can be reconstructed even after the dish is renamed or its category deactivated. A booking retains the assigned table ID and account ID. Its guest contact information comes from the current account. [Cart and snapshot reads](../routes/orders.js) · [Staff record queries](../staff-dashboard.js)

### Table and field dictionary

| Table | Columns and SQL types | Keys and business meaning |
| --- | --- | --- |
| `users` | `id serial`, `email text`, `name text`, `phone text`, `hash text`, `admin boolean`, `cart_revision bigint` | PK `id`, UQ `email`. Public registrations default to customer. The cart revision starts at zero and changes with successful edits or checkout. |
| `sessions` | `token text`, `uid int`, `expires timestamptz` | PK `token`, FK `uid → users.id`. Each account can have several sessions. Requests require an unexpired token. |
| `categories` | `name text`, `active boolean` | PK `name`. Categories default to active. Turning one off hides its dishes from public browsing and blocks purchasing them. |
| `dishes` | `id serial`, `name text`, `category text`, `description text`, `price int`, `photo text`, `available boolean` | PK `id`, FK `category → categories.name`. SQL checks price ≥ 0. The photo key identifies a bundled image. |
| `cart` | `uid int`, `dish int`, `qty int` | Composite PK `(uid, dish)`. Both columns are FKs to `users.id` and `dishes.id` respectively. SQL limits quantity to 1–99. An empty cart has zero rows. |
| `pending_cart_adds` | `token text`, `browser_key text`, `dish int`, `qty int`, `expires timestamptz` | PK `token`, FK `dish → dishes.id`. The browser key binds the one-use token to its originating browser. Quantity is 1–99. Expiry defaults to one hour and is indexed. |
| `orders` | `id serial`, `uid int`, `items jsonb`, `total int`, `status text`, `created timestamptz`, `checkout_key text`, `contact_name text`, `contact_phone text`, `payment_state text`, `note text` | PK `id`, FK `uid → users.id`, UQ `(uid, checkout_key)`. Item entries contain `name`, `price` and `qty`. SQL limits payment state to `pickup`, `demo_paid` or `demo_refunded`. Old receipts default to pickup. |
| `tables` | `id serial`, `seats int`, `active boolean` | PK `id`. The UI uses this ID as the table number. The staff route validates capacity 1–8 and protects existing assignments. |
| `bookings` | `id serial`, `uid int`, `tid int`, `start_at timestamptz`, `guests int`, `status text`, `request_key uuid`, `note text` | PK `id`, FKs `uid → users.id` and `tid → tables.id`, UQ `(uid, request_key)`. The end time is derived from the start. The confirmation number is the booking ID. |
| `menu_updates` | `name text` | PK `name`. Stores applied schema and seed markers. It contains no customer data. |

The proposal’s cart header and item tables are represented by `cart` plus the user’s revision. Proposed order-item rows are represented by the order’s JSONB array. Category names serve as keys, roles are a boolean, and order and booking statuses are validated by route logic. The application serializes booking assignments with a transaction lock. The proposed GiST constraint, general status/date reporting indexes and scheduled session cleanup are absent. These choices matter if another service ever writes directly to this database. [DDL](../db.js) · [Order writes](../routes/orders.js) · [Booking writes](../routes/reservations.js)

## Product requirements and evidence

The numbered objectives follow §3 of the detailed proposal. The PDF proposal groups order placement and tracking together. Both are covered here. The following sections also trace the proposal’s acceptance scenarios, wireframes, later product requests and course deliverables.

| Proposal objective | Where to see it | How the implementation satisfies it |
| --- | --- | --- |
| 1. Searchable, categorized menu with descriptions, prices and availability | **Menu**, `/menu?q=pesto`, category chips and `/dish/:id` | The query matches dish names and active categories. Detail shows ingredients or description, unit price, photo and availability. Staff controls determine what can be ordered. [Menu](../routes/menu.js) · [Dish view](../views/guest/dish.ejs) |
| 2. Persistent cart and server-validated pickup order | **Add to cart → Cart → Place pickup order**, `/cart`, `POST /checkout` | The signed-in account owns its lines. The server validates quantities and availability, recalculates cents, detects changes and commits the order and cart removal together. [Order route](../routes/orders.js) · [Review screen](../views/guest/cart.ejs) |
| 3. Own order details and progress | **Account → Pickup orders**, `/account?tab=orders` | History is selected by signed-in user ID. Every receipt shows purchased items, total, payment state and current status. Staff updates appear on refresh. [Account query](../routes/accounts.js) · [Receipt](../views/guest/account.ejs) |
| 4. Confirm a reservation only when a table fits | **Reservations → Find a seating → Confirm reservation**, `/reserve` | Future service time, party size, active capacity and overlap are checked at confirmation. A transaction assigns one suitable table and returns the booking number. [Reservation route](../routes/reservations.js) |
| 5. Customer registration, login, logout and personal history | `/register`, `/login`, **Account → Reservations / Contact details / Sign out** | Validated registration creates a customer and session. Guests can edit contact details, review their own records and cancel eligible bookings. Logout invalidates the session. [Accounts](../routes/accounts.js) · [Access checks](../middleware.js) |
| 6. Staff management of menu, orders, tables and reservations | `/admin` under **Overview, Orders, Reservations, Menu items, Categories, Dining tables** | Staff can create dishes/categories/tables, edit dish fields and table capacity, set availability and update permitted order/booking states. The overview links metrics to underlying records. [Staff actions](../routes/admin.js) · [Dashboard](../staff-dashboard.js) |
| 7. Consistent records and role-appropriate access | Guest history, protected `/admin` and every checkout/confirmation write | Middleware guards staff access. Account-scoped queries, FKs, uniqueness rules, snapshot data and transactions enforce ownership and write consistency. [Middleware](../middleware.js) · [Schema](../db.js) · [Transactions](../postgres.js) |

### Acceptance checks

The twelve scenarios follow §9.3 of the detailed proposal. Test links point to the cases in the reviewed revision. “Live” means the published Worker was exercised in Chromium. “Isolated” identifies a check against a disposable database. [Automated suite](../test/workflows.test.js) · [Reviewed release](https://github.com/fl1034/web/actions/runs/48231916887)

| Scenario | Expected and observed outcome | Evidence |
| --- | --- | --- |
| 1. Existing normalized email | Reusing an email with different casing returns a field error. | [Registration tests](../test/workflows.test.js#L496) and live registration. |
| 2. Another guest’s records or staff URL | Each guest sees only their own history. The staff route returns 403 to a customer. Booking cancellation also checks ownership. | [Access test](../test/workflows.test.js#L172), [booking ownership test](../test/workflows.test.js#L363) and two live guest sessions. |
| 3. Cart quantity or removal | Add and update change the total. Removal empties the line and an empty cart cannot be checked out. | [Cart limits and empty checkout](../test/workflows.test.js#L212) and live multi-item cart. |
| 4. Changed price or availability | An old checkout form is rejected and the cart requires review. | [Stale-cart tests](../test/workflows.test.js#L315) and an isolated staff price edit with an open guest cart. |
| 5. Successful checkout | A single receipt is stored with purchase values and the cart is cleared. | [Checkout and receipt test](../test/workflows.test.js#L221) and live pickup and simulated-payment orders. |
| 6. Retry or failed checkout | Concurrent submits yield one order. A declined simulation preserves the cart. An isolated forced write failure rolled back the order and preserved its cart. | [Concurrent retry and decline test](../test/workflows.test.js#L221), [transaction implementation](../postgres.js) and prior isolated rollback check. |
| 7. Staff advances an order | A skipped stage is rejected. Each allowed transition appears on the guest receipt after refresh. | [Kitchen sequence test](../test/workflows.test.js#L278) and live progression through completed. |
| 8. Simultaneous requests for one table | Only one overlapping reservation obtains the eight-seat table. Resubmitting a successful booking returns its original number. | [Concurrent bookings](../test/workflows.test.js#L363), [repeated booking](../test/workflows.test.js#L390) and live stale-slot rejection. |
| 9. Invalid service time or capacity | Invalid dates, out-of-schedule times and oversized parties are rejected. Searches omit slots that cannot fit the party. | [Invalid inputs](../test/workflows.test.js#L565), [capacity changes](../test/workflows.test.js#L432) and live last-table search. |
| 10. Cancel an upcoming reservation | The owner can cancel. The booking remains in history and the released slot becomes available again. | [Cancellation and reuse](../test/workflows.test.js#L363) and live cancellation. |
| 11. Menu price changes after purchase | The old receipt retains the purchased price. Subsequent checkouts use the current catalogue. | [Historical-price test](../test/workflows.test.js#L315). |
| 12. Application restarts | Stored records remain accessible. Replaying a checkout after restart returns the original receipt and payment state. | [Restart test](../test/workflows.test.js#L408) and an earlier isolated restart check covering accounts, carts, orders and bookings. |

Additional automated cases cover legacy receipts, contact snapshots after profile edits, invalid staff forms and the signed-out quantity fix through both login and registration. The live browser review exercised all 34 dish pages, six filters, ten slideshow entries, decline, approval, simulated refund, pay at pickup, date/status filters, customer separation and booking conflicts. Public layouts were checked at 360, 390 and 768 CSS pixels and signed-in guest pages at 390 pixels using Chromium emulation. These are functional checks. Throughput, production load and restaurant time savings were not measured. [Legacy receipts](../test/workflows.test.js#L167) · [Contact history](../test/workflows.test.js#L419) · [Sign-in continuation](../test/workflows.test.js#L658)

## Screen coverage and design differences

| Proposed screen | Final location and behavior | Difference from the detailed wireframe |
| --- | --- | --- |
| W1. Login and registration | `/login` and `/register` provide visible labels, field errors, a password confirmation on registration, and a return to a pending dish or seating. | These are two linked screens. [Account templates](../views/guest/auth.ejs) |
| W2. Home and menu | `/` introduces the restaurant. `/menu` offers search, category chips, food cards and quick add. | The requested dedicated landing page precedes the ordering experience. [Home](../views/home.ejs) · [Menu](../views/menu.ejs) |
| W3. Dish detail | `/dish/:id` shows photo, category, description, price, availability and quantity. | A signed-out add carries the selected dish and quantity through authentication. [Dish](../views/guest/dish.ejs) |
| W4. Cart and checkout | `/cart` combines cart edits and review, shows price and payment choice, accepts a note and links an empty cart back to the menu. | Contact name and phone are saved at checkout and appear on the staff ticket. The review screen omits those fields. [Cart](../views/guest/cart.ejs) |
| W5. Customer dashboard and order detail | `/account` contains orders, reservations and profile tabs. A successful checkout links to its receipt. | Receipts show quantity and extended line price. The wireframe also requested a separate saved unit price. Reservation history shows start and 90-minute duration. [Account](../views/guest/account.ejs) |
| W6. Reservation and confirmation | `/reserve` shows date, party size, available starts and the selected seating. Confirmation opens the account booking card. | The end time is derivable. Some invalid or stale submissions lead to an error page with a return link. [Booking form](../views/guest/reserve.ejs) · [Error page](../views/error.ejs) |
| W7. Administrator dashboard | `/admin` shows service totals, queues, a seven-day chart and table occupancy. | Clickable metrics and the table overview extend the wireframe. [Overview](../views/staff/overview.ejs) |
| W8. Menu and category management | `/admin?tab=menu` and `/admin?tab=categories` support creation, dish editing and availability changes. | The staff dish list omits category/availability filters. A required local photo picker replaces the optional URL. Existing category names are read-only and categories have no description. [Dishes](../views/staff/menu.ejs) · [Categories](../views/staff/categories.ejs) |
| W9. Order management | `/admin?tab=orders` provides filters, saved contact information, notes, items, payment state and permitted status updates. | The staff **Save status** action applies a cancellation directly. [Record detail](../views/staff/record.ejs) |
| W10. Reservation and table management | `/admin?tab=reservations` and `/admin?tab=tables` show requests, assignments, seating, status and capacity controls. | A table uses its generated ID as its label. Guest booking cancellation prompts for confirmation when browser JavaScript is enabled. Staff status changes save directly. [Tables](../views/staff/tables.ejs) · [Records](../views/staff/record.ejs) |

### Later product requests

| Request | Final behavior and location |
| --- | --- |
| A distinct visual identity and a landing page before ordering | The homepage uses a dining-room hero, photography-led kitchen gallery and links to menu and reservations. Textured backgrounds, burgundy accents, rounded surfaces and locally served typography carry through the site. Form, receipt and staff layouts are tailored to their tasks. [Homepage](../views/home.ejs) · [Palette](../public/palette.css) · [Rounded surfaces](../public/corners.css) |
| More dishes, slides and selective motion | The seeded menu has 34 photographed dishes in six categories. The ten-slide kitchen gallery aligns with the landing hero and offers previous, next, play and pause. Explicit play advances immediately, then every 6.5 seconds while visible. Automatic playback respects reduced motion. Scroll effects and steppers enhance discovery and selection. [Catalogue and slides](../menu-seed.js) · [Gallery controller](../public/home-gallery.js) · [Menu motion](../public/menu-motion.js) |
| Operational staff screens | The dashboard provides a sidebar, metrics, drill-downs, record queues, a chart and a table plan. Customer screens emphasize the current task, such as selecting a seating or reviewing a receipt. [Staff layout](../views/admin.ejs) · [Guest layouts](../views/guest) |
| Simulated payment and input validation | Pay at pickup remains available. Test approval, decline and refund are visible to guests and staff. Accounts share client/server field checks. The server also validates quantities, notes, dates, IDs, prices, party sizes and status changes. Some failures use a dedicated error screen. [Payment flow](../routes/orders.js) · [Validation](../validation.js) · [Staff validation](../routes/admin.js) |
| Publishing and the signed-out cart fix | Actions deploys the Worker and publishes a Pages entry. A signed-out guest’s selection resumes once after authentication, including after registration form errors. [Workflow](../.github/workflows/publish.yml) · [Regression tests](../test/workflows.test.js#L658) |

## Screens from the final application

These screenshots were captured on the reviewed application revision with a fresh local database. The customer, order and booking are demonstration records. The same order appears in checkout, the customer’s receipt and the staff ticket.

### Restaurant discovery

![Landing page with dining-room photography and kitchen introduction.](figures/landing.webp)

**Landing page.** A visitor first encounters the restaurant and can choose to explore the kitchen, browse dishes or reserve a table. The gallery below the hero shares its right-hand alignment.

![Pickup menu showing category filters, search and photographed dish cards.](figures/menu.webp)

**Pickup menu.** Each card shows a dish, category, price and description. A guest can add one serving here or open the detail screen to select a quantity.

### Account creation and checkout

![Registration form with labeled name, phone, email, password and password confirmation fields.](figures/registration.webp)

**Registration.** Contact information identifies the pickup customer. Password confirmation catches typing errors before creating the account.

![Cart with two Margheritas, one tiramisu, a CAD 46 total and an approved test payment selected.](figures/checkout.webp)

**Checkout.** Two Margheritas at CAD 18 each and one tiramisu at CAD 10 total CAD 46. The customer can change a quantity, remove an item, choose a payment option or add a note.

### The same order on both sides

![Customer receipt for the CAD 46 simulated payment, showing item quantities and the placed stage.](figures/receipt.webp)

**Customer receipt.** The purchased quantities, line totals, note and simulated payment survive checkout. The progress indicator starts at placed.

![Staff order detail for the same order, with contact details, payment, note and status control.](figures/staff-order.webp)

**Staff ticket.** Staff see the same order number, items and amounts, with the contact details and state transition control needed to fulfil it.

### A seating and its confirmation

![Reservation form with a party of four, a selected 6 p.m. seating and a confirmation button.](figures/seatings.webp)

**Availability.** The guest checks the date and party size first. Selecting an offered time reveals the special-request field and confirmation action.

![Guest account showing the confirmed booking for four, its start, its 90-minute duration and cancellation control.](figures/booking.webp)

**Booking confirmation.** The customer receives a booking number. The reservation remains available in account history and can be cancelled before its start. The staff overview earlier in the guide shows the same party as an upcoming arrival.

## Installation, configuration and release

### Run a local demonstration

Use Node.js 24 and npm. From a terminal, run the following commands. For an existing checkout, start with `npm ci` in its root directory.

```sh
git clone https://github.com/fl1034/web.git
cd web
npm ci
npm start
```

Open **http://localhost:3000**. First startup creates the schema, menu and six tables. Register a customer at `/register`. To create a local staff login, stop the local server, choose an unused email address and start it again with the following Bash commands. Enter a password of at least 12 characters when prompted. The account can then sign in at `/login` and open `/admin`. After initialization you can restart with the seed variables unset. Existing accounts are never promoted by this seed. [Startup](../server.js) · [Administrator creation](../routes/accounts.js)

```bash
export ADMIN_EMAIL='staff-demo@example.test'
read -rs -p 'Local staff password: ' ADMIN_PASSWORD
echo
export ADMIN_PASSWORD
npm start
```

| Setting or command | When to use it |
| --- | --- |
| `npm run dev` | Local development with automatic server restarts. |
| `PORT`, `DATA_DIR` | Change the listening port or the default `.data/` directory. Use one PGlite process per directory. Reuse the directory to preserve records. |
| `DATABASE_URL` | Select an external PostgreSQL database for the Node runtime. Use a dedicated database and a user with schema-creation privileges. Without this setting, Node selects PGlite. |
| `RESTAURANT_ZONE` | Change the restaurant’s display and booking timezone. Default is `America/Regina`. The seating schedule and duration are defined in code. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional first-time staff seed. Use a fresh address and a private password. For a live Worker, configure these as Worker secrets. |
| `npm test` | Run HTTP-level Node workflow tests. The harness creates isolated accounts and a temporary PGlite database, starts the app and removes its test data afterward. |
| `npx wrangler deploy --dry-run` | Build the Worker, precompiled templates and assets locally without releasing. |
| `npx wrangler dev` | Exercise the Worker runtime locally. Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to a disposable PostgreSQL database first. |

### Publish and verify

1. Configure the Cloudflare `HYPERDRIVE` binding for the Neon PostgreSQL database. Use the configuration ID in Wrangler and disable query caching. The `PASSWORD_HASHERS` binding and its class migration are also declared in Wrangler.
2. Configure `CLOUDFLARE_API_TOKEN` as a GitHub Actions repository secret for the account hosting the Worker. If needed, identify that account with the `CLOUDFLARE_ACCOUNT_ID` repository variable. Set the repository’s Pages source to **GitHub Actions**. The database connection credentials are held by Hyperdrive.
3. A push to `main` or a manual run of **Publish Oliva Trattoria** installs dependencies, runs the tests and deploys through Wrangler. The verification step requests `/`, `/menu`, `/reserve` and `/login` on the Worker and checks each response for page-specific content.
4. After verification, the workflow publishes the generated Pages `index.html` and `404.html`. Both forward to the verified Worker origin. Visit the Worker for a direct link to a search or reservation page. [Wrangler configuration](../wrangler.jsonc) · [Workflow](../.github/workflows/publish.yml) · [Verification and Pages files](../worker/pages.mjs)

## Operating limits and scope

- **Restaurant model.** The system serves one restaurant, one currency and pickup orders. CAD prices are final for the demonstration. The application has no separate tax engine, delivery, discounts, inventory purchasing, loyalty program or multi-branch management.
- **Payments.** Pay at pickup and simulated approval, decline and refund cover the requested demonstration. They do not connect to a bank or payment gateway. Staff record pickup progress. The application does not reconcile cash, cards or settlements.
- **Dining room.** Each booking occupies one table for 90 minutes. Hours and duration are code-defined. The system does not combine tables or support waitlists, deposits, individually selected tables or variable seating lengths.
- **Records and notifications.** Status updates appear on refresh. Email/SMS notifications, password recovery, account deletion and permanent deletion of historical orders or bookings are outside the delivered scope.
- **Scale and enforcement.** Dashboard filtering currently loads records into application memory, and booking confirmation serializes assignment for the whole restaurant. The application enforces several required-field, transition and capacity rules. Any new writer to the database would need to preserve them. Login attempt counts are local to each process or isolate.
- **Presentation and accessibility.** Core ordering, booking and search forms use server-rendered HTML. Gallery motion and some prompts use JavaScript. A direct Worker deep link retains its route with JavaScript disabled. The Pages fallback opens the homepage. The browser evidence covers Chromium and emulated mobile widths. A formal accessibility audit, device-lab assessment and load test were outside this review.

[Business rules](../restaurant.js) · [Dashboard implementation](../staff-dashboard.js) · [Reservation implementation](../routes/reservations.js) · [Published entry behavior](../worker/pages.mjs)

## Course deliverables and demonstration

| Requirement in the final-project brief | Where the evidence is and what remains |
| --- | --- |
| Team of up to three, selection from the course list, participation and responsibilities | The proposal cover names Feitian Li. The supplied materials identify the restaurant project. Full roster, official list selection and individual contributions require confirmation by the team. |
| Phase 1 · 30% · Title, team details, problem, purpose, users, objectives, scope and modules | The supplied proposal PDF identifies the project, author and intended system. Its §§1–5 cover the problem, objectives, scope and modules. The detailed Markdown proposal enumerates seven objectives. Proposed individual roles are unverified. |
| Phase 1 · Wireframes and table designs | The proposal describes guest and staff screens and the entity model. The detailed proposal’s §§7–8 record W1–W10, proposed fields, keys and relationships. The screen comparison and database dictionary above reconcile those designs with the built system. |
| Phase 2 · 40% · Workable Node prototype with navigation, forms, screens and workflows | The separate prototype phase was skipped by project direction. The final application demonstrates these functions using a seeded database. A separate prototype submission is not evidenced. |
| Phase 3 · 30% · Completed application and project files | The reviewed revision includes the Node/Express source, EJS views, database initialization, assets, dependency lockfile, tests and deployment configuration. [Source at reviewed revision](https://github.com/fl1034/web/tree/1e24062c3c8bbea04f588c22d5f44904ca1c1f41) |
| Phase 3 · Documentation | This guide provides title, overview, objectives, modules, implemented features, architecture, database fields and relationships, screenshots, setup instructions and known limitations. |
| Phase 3 · Live introduction, major workflows, technical explanation and questions with all members | The walkthrough below covers the application content. Participation, delivery of the presentation and answers given must be evidenced at the demonstration. |
| Phase 3 · Named individual role descriptions | The brief asks for each member’s role, modules/features, development tasks, testing and documentation responsibilities, and other contributions. A proposal cover establishes authorship of that document. Individual implementation and presentation contributions are unverified. |

### Demonstration walkthrough

Use the local database and two separate browser profiles, one customer and one staff. This keeps the signed-in roles distinct. Register a second guest if demonstrating competition for the only eight-seat table.

| Step | What to show | Technical point to explain |
| --- | --- | --- |
| 1. Introduce the restaurant | Open the homepage, advance a gallery slide, open **Menu** and search for “pesto.” | Pages redirects to the Worker. Express reads the search query, PostgreSQL returns matching dishes and EJS builds the HTML. |
| 2. Move from visitor to customer | While signed out, select three servings on a dish, choose **Add to cart** and sign in or register. | The one-use browser-bound addition restores the exact selection. Quantity and account validation run on the server. |
| 3. Complete a pickup | Open checkout, choose test decline and enter a note. Retry with test approval and open the receipt. | A decline retains the cart. Approval snapshots current prices and contact details and clears the cart in one transaction. |
| 4. Work the kitchen queue | In the staff profile, open **Orders**, find the ticket and advance its status. Refresh the customer receipt. | Both screens read one order. The staff action checks the prior status before updating it. |
| 5. Demonstrate booking capacity | Search a future date for eight guests. Confirm a seating, inspect the competing guest’s available times, then cancel and search again. | There is one seeded eight-seat table. A conflicting start disappears, an exactly adjacent start fits, and cancellation releases capacity. |
| 6. Show administration | Open the dashboard metric drill-downs, a dish editor and the table assigned to a booking. | Dashboard counts use the restaurant’s local day. Deactivation and capacity checks preserve existing guest commitments. |

**Evidence boundaries.** The course brief (Final.txt), Proposal.pdf, Restaurant_Ordering_Reservation_Proposal.md and its short version establish the intended scope. The source, versioned tests, deployment workflow, prior browser review and fresh isolated screenshots establish implementation evidence. A live site and repository can demonstrate the product. Course submission receipts, grading, team attendance and individual authorship of code require separate records.
