# Oliva Trattoria code reference

A file-by-file guide to the restaurant application, reviewed 9 December 2026 at [revision 1e24062](https://github.com/fl1034/web/tree/1e24062c3c8bbea04f588c22d5f44904ca1c1f41). Use the [requirements checklist](requirements-checklist.md) to start from a feature or course requirement.

**Jump to** · [Application and database](#application-and-database) · [Customer and staff workflows](#customer-and-staff-workflows) · [Browser interactions](#browser-interactions) · [Worker, build and release](#worker-build-and-release) · [Workflow test harness and cases](#workflow-test-harness-and-cases) · [Templates and inline functions](#templates-and-inline-functions) · [Styles, configuration and project files](#styles-configuration-and-project-files) · [Dish photography](#dish-photography) · [Documentation files](#documentation-files)

## How to use this reference

For each JavaScript file, the introduction identifies its caller or runtime. Each row gives a function’s parameters, its source location and what it returns, renders or changes. Descriptive names identify anonymous callbacks. Linked line ranges lead to the reviewed version on GitHub. The reference includes every function expression and declaration in the 27 tracked JavaScript files, including test cases and nested callbacks. The template section also identifies inline EJS helpers and the browser cancellation handler.

| Follow a request | Read these files in order |
| --- | --- |
| A visitor adds three servings before signing in | `app.js` registers the cart route before the customer guard. `routes/orders.js` saves the selection. `routes/accounts.js` consumes it during sign-in. `views/guest/cart.ejs` displays three servings. |
| A guest places an order | `views/guest/cart.ejs` submits a signature. `routes/orders.js` rechecks the cart and commits the order. `routes/accounts.js` loads its receipt. `views/guest/account.ejs` renders it. |
| Two guests request the last eight-seat table | `routes/reservations.js` computes offered starts. Its confirmation transaction serializes the final allocation. `routes/admin.js` takes the same bookings lock when staff edit table capacity. |
| A deployed request needs SQL | `worker/index.mjs` installs the shared app. `worker/database.mjs` binds a request-local pool through Hyperdrive. `postgres.js` maintains one PostgreSQL client for each transaction. |

**Repository scope.** The file inventory covers all 96 tracked paths in the reviewed application revision, including images, font files, templates, styles, configuration and license files. The documentation appendix lists the guides and figures added in this workspace. Installed dependencies, generated Worker output and local database contents are outside the source inventory.

## Application and database

### server.js

Local entry point invoked by npm start or npm run dev. Configures static HTTP routes before mounting the shared Express application. Startup initializes the selected database before accepting requests. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/server.js)

| Function or callback | Behavior and result |
| --- | --- |
| Local app configuration · `(app)` · [L6](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/server.js#L6-L17) | Mounts public/ at the root and exposes npm-provided icon and font files under /icons and /fonts. Local EJS rendering uses the installed view engine. |
| `start()` · [L19](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/server.js#L19-L25) | Initializes the schema, seeds an optional staff account, then listens on PORT or 3000 on all interfaces. |
| Listening notification · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/server.js#L22-L24) | Logs the bound port after successful startup. The test harness uses this message to discover the ephemeral port. |
| Startup failure · `(error)` · [L27](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/server.js#L27-L30) | Logs the startup error and exits with status 1 so the process manager can detect failure. |

### app.js

Both server.js and worker/index.mjs call this application factory. The order of registration defines which endpoints visitors, customers and staff can reach. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/app.js)

| Function or callback | Behavior and result |
| --- | --- |
| `createApp(configure)` · [L23](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/app.js#L23-L63) | Builds and returns the Express app. Installs EJS locals, ID validation, runtime-specific middleware, URL-encoded parsing and session loading. Registers public routes and signed-out cart additions first, then the customer guard, staff guard and final error handler. |

### middleware.js

Shared Express middleware supplies the signed-in user and cart count to views, checks incoming form requests, and converts failures to pages with a relevant return link. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js)

| Function or callback | Behavior and result |
| --- | --- |
| `pendingCartAddToken(path)` · [L13](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L13-L17) | Extracts the 32-character hex token from a local /cart?add=… continuation. Unrecognized paths produce undefined. |
| `safeDestination(path)` · [L19](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L19-L26) | Returns an allowlisted local destination, including a pending cart addition or a fully specified seating. Falls back to the homepage for other values. |
| `loadSession(req, res, next)` · [L28](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L28-L66) | Parses cookies, issues a CSRF cookie when needed, requires matching tokens on POST and rejects multi-valued fields. Loads an unexpired session and its cart count, attaches req.user and view locals, then calls next(). |
| Cookie pair · `(s)` · [L30](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L30) | Converts each semicolon-delimited cookie into a trimmed key/value pair for Object.fromEntries. |
| Scalar-field check · `(value)` · [L40](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L40) | Returns true for a string field. The surrounding every() rejects repeated or structured parameters before handlers use them. |
| `validateRecordId(req, res, next, id)` · [L68](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L68-L71) | Validates an :id route parameter as a positive PostgreSQL integer before allowing the handler to run. |
| `requireUser(req, res, next)` · [L73](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L73-L80) | Admits authenticated requests and public GET /reserve. Redirects a signed-out request to login with a safe return path. |
| `requireAdmin(req, res, next)` · [L82](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L82-L90) | Checks the authenticated user’s admin flag. Continues for staff or throws a public HTTP 403 error. |
| `errorReturnPath(req)` · [L92](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L92-L100) | Selects a return destination based on the failed route and current role. Checkout failures lead to the cart and booking failures lead to reservations. |
| `handleError(err, req, res, next)` · [L102](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/middleware.js#L102-L140) | Renders recoverable login/registration errors with the submitted non-password values. Handles malformed forms separately, logs unexpected failures and shows a general error page. |

### restaurant.js

Shared restaurant policy and view helpers. The module defines CAD formatting, the restaurant timezone, five kitchen stages and half-hour start times from 11:00 to 20:30. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js)

| Function or callback | Behavior and result |
| --- | --- |
| `nextOrderStatuses(status)` · [L14](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L14-L20) | Returns allowed next states. A placed or confirmed order may also be cancelled. Unknown and terminal states have no next transition. |
| `money(cents)` · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L22-L24) | Converts stored integer cents to an en-CA formatted CAD amount for templates. |
| `time(timestamp)` · [L26](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L26-L30) | Converts a stored timestamp to the restaurant timezone and formats the month, day and local time for display. |
| `seatingTimeLabel(slot)` · [L32](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L32-L34) | Converts a 24-hour HH:mm seating value to a 12-hour clock label while preserving the underlying slot value. |
| `paymentLabel(order)` · [L36](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L36-L42) | Converts stored payment and order states into a receipt label. Covers simulated payment, simulated refund, cancelled pickup and pay at pickup. |
| `renderPage(res, page, data = {})` · [L44](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/restaurant.js#L44-L46) | Renders the site layout with a page identifier and supplied view data. Guest handlers use it to select the corresponding partial. |

### validation.js

Server-side validation primitives used across route modules. Predicates return booleans. Parsers return cleaned data or raise a presentable input error through check(). [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js)

| Function or callback | Behavior and result |
| --- | --- |
| `check(condition, message)` · [L1](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L1-L3) | Returns normally for a satisfied condition. Otherwise throws an Error marked public for the error middleware. |
| `isIntegerInRange(value, min, max)` · [L5](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L5-L14) | Accepts a canonical unsigned integer string or number, checks safe-integer conversion and inclusive bounds, and rejects fractions, signs and leading-zero strings. |
| `hasText(value, maxLength)` · [L16](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L16-L23) | Requires a nonblank string within the caller’s length limit. Rejects control characters in names and descriptions. |
| `searchText(value, maxLength = 100)` · [L25](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L25-L34) | Returns trimmed search or filter text. Missing or empty input produces an empty string. Overlong input and disallowed control characters raise a public error. |
| `isCalendarDate(value)` · [L36](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L36-L47) | Verifies the YYYY-MM-DD shape and round-trips it through UTC to reject impossible calendar dates and year zero. |
| `optionalNote(value)` · [L49](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/validation.js#L49-L58) | Converts a missing or blank optional note to null. Trims valid text and rejects disallowed control characters or more than 400 characters. |

### node-database.js

Runs at import time. With DATABASE_URL it creates a pg.Pool and wraps it with postgresDatabase. Otherwise it creates the selected DATA_DIR (default .data) and opens persistent embedded PGlite. Exports the resulting adapter for local Node and tests. This file defines no functions. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/node-database.js)

### postgres.js

Adapter used by a local pg.Pool and by the Worker’s request-bound pool. Consumers receive query and transaction methods. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/postgres.js)

| Function or callback | Behavior and result |
| --- | --- |
| `postgresDatabase(pool)` · [L1](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/postgres.js#L1-L19) | Wraps the given pool in the interface used by the route and schema modules. |
| `query(...args)` · [L3](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/postgres.js#L3) | Forwards SQL and bound values to pool.query and returns its result promise. |
| `transaction(fn)` · [L4](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/postgres.js#L4-L17) | Checks out one client, begins a transaction, awaits the caller’s function and commits its result. On error it rolls back and rethrows. Releases the client in finally. |

### db.js

Owns the PostgreSQL schema, initial dining tables, menu updates and row-reading helpers. Both runtimes import its database through the #oliva-database alias. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js)

| Function or callback | Behavior and result |
| --- | --- |
| `createSchema(transaction)` · [L8](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L8-L39) | Executes idempotent table, column and index definitions using the transaction’s exec or query interface. Includes payment/contact migrations and the per-user checkout and reservation retry keys. |
| `addDishes(transaction, dishes)` · [L41](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L41-L55) | Accepts seed tuples and a transaction. Inserts missing categories and missing dishes in seed order, matching an existing dish by case-insensitive name within its category. |
| Seed category · `(dish)` · [L42](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L42) | Extracts the category from each tuple. A Set deduplicates categories before insertion. |
| `seedRestaurant(transaction)` · [L57](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L57-L64) | Checks whether categories already exist. On an empty catalogue, loads the original dishes and six tables with capacities 2, 2, 4, 4, 6 and 8. |
| `updateMenu(transaction)` · [L66](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L66-L78) | Claims each named menu update in menu_updates. Loads the associated batch only when the marker was newly inserted. |
| `init()` · [L82](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L82-L104) | Checks the schema version marker and handles a database that has no marker table yet. Runs initialization inside one transaction when necessary. |
| Initialization transaction · `(transaction)` · [L92](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L92-L103) | Takes a PostgreSQL advisory lock, creates the schema, claims the version marker and runs seed routines once. Concurrent initializers recheck the marker. |
| `queryRows(sql, values = [], connection = db)` · [L106](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L106-L109) | Runs parameterized SQL using the supplied connection or the default adapter and returns the result’s rows array. |
| `queryOne(sql, values = [], connection = db)` · [L111](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/db.js#L111-L114) | Calls queryRows and returns the first row. An empty result produces undefined. |

### menu-seed.js

Exports the original, expanded and specials batches. Each tuple contains the dish name, category, description, integer price in cents and bundled photo key. db.js seeds them, the staff editor consumes menuPhotos, and the homepage consumes gallerySlides. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/menu-seed.js)

| Function or callback | Behavior and result |
| --- | --- |
| Build photo lookup · `([name, , , , photo])` · [L247](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/menu-seed.js#L247-L250) | Reads name and photo key from each dish tuple. Builds the photo-key-to-name map used by the staff picker and slide captions. |
| Build gallery slide · `([photo, alt])` · [L263](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/menu-seed.js#L263) | Enriches each of ten photo/alt-text pairs with the dish name from menuPhotos. Returns objects for the home template. |

## Customer and staff workflows

### routes/accounts.js

Handles the public account forms, login and registration, plus authenticated profile, history and logout routes. Shares field validation with the browser and invokes the selected password implementation. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js)

| Function or callback | Behavior and result |
| --- | --- |
| `authPage(req)` · [L16](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L16-L20) | Maps the requested path to login or register, normalizing case and a trailing slash. |
| `accountForm(req, res)` · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L22-L26) | Renders the appropriate account form with a validated next destination. |
| `limitSignInAttempts(ip)` · [L28](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L28-L37) | Counts attempts in a ten-minute window by client address. A new window resets the counter. Attempt 41 raises a public error. State is per process or Worker isolate. |
| `signInOrRegister(req, res)` · [L39](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L39-L95) | Validates the fields, normalizes email and checks an existing user. For registration it prepares a new hash. For login it verifies the existing hash. On success it sets the session cookie and redirects to the resolved destination. |
| `invalid(fieldErrors)` · [L49](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L49-L50) | Returns the account form with HTTP 400, field errors and retained contact values. Passwords are excluded from re-rendered values. |
| Authentication transaction · `(transaction)` · [L72](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L72-L91) | Creates the customer on registration, detects an email collision, resumes any pending cart add, and creates a seven-day session. Returns the destination or null for a duplicate registration. |
| `logout(req, res)` · [L97](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L97-L103) | Deletes the current session token from the database, clears the session cookie and redirects to the homepage. |
| `saveProfile(req, res)` · [L105](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L105-L121) | Validates submitted name and phone for the signed-in account. On error renders the profile with field feedback. On success updates the two fields and redirects to the saved profile. |
| `account(req, res)` · [L123](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L123-L141) | Chooses the account tab, loads orders and bookings by signed-in user ID, and renders the guest’s receipts, reservations or contact form. |
| `seedAdmin()` · [L143](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/accounts.js#L143-L154) | Optionally creates an administrator from seed environment variables. Requires a password of at least 12 characters and an unused email. An existing account retains its role. |

### routes/menu.js

Public discovery and catalogue handlers. The menu and dish pages read staff-maintained catalogue records. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/menu.js)

| Function or callback | Behavior and result |
| --- | --- |
| `home(req, res)` · [L5](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/menu.js#L5-L18) | Renders the restaurant introduction with gallery slides and service start limits. Redirects older root URLs carrying a menu search or category to /menu with those filters. |
| `menu(req, res)` · [L20](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/menu.js#L20-L31) | Validates search/category, fetches active categories and dishes, and renders a filtered menu. Escapes SQL wildcard characters in the name search before using bound values with ILIKE. |
| `dish(req, res)` · [L33](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/menu.js#L33-L40) | Loads one dish in an active category by ID. An unknown or hidden dish raises a public error. The template handles availability for a visible dish. |

### routes/orders.js

Owns persistent cart changes, the one-use guest-to-customer handoff and checkout. Cart reads join users, dishes and categories. Historical receipts are written as purchased item snapshots in orders.items. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js)

| Function or callback | Behavior and result |
| --- | --- |
| `cartSignature(items)` · [L13](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L13-L27) | Returns a SHA-256 digest of the ordered cart snapshot. Its input includes the cart revision, quantities, prices, names and availability. Checkout uses it for stale-review detection and per-user retry lookup. |
| Review tuple · `(item)` · [L14](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L14-L22) | Encodes each row’s revision as a string, then adds dish ID, name, quantity, price and both availability flags in a stable order for hashing. |
| `cartTotal(items)` · [L29](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L29-L31) | Returns the sum of line totals in integer cents from database rows. |
| Line amount · `(sum, item)` · [L30](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L30) | Adds unit price multiplied by quantity to the running total. |
| `showCart(res, userId, options = {})` · [L40](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L40-L56) | Loads the customer’s cart and renders quantities, signature, current prices and flags. Accepts optional decline state, note and status notice when re-rendering. |
| Serving count · `(sum, item)` · [L51](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L51) | Adds quantities across dishes to display the number of servings. |
| Unavailable-line check · `(item)` · [L52](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L52) | Returns true when a dish or its category prevents checkout. |
| `cart(req, res)` · [L58](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L58-L64) | Converts a recognized notice code into customer-facing text and renders the current customer’s cart. |
| `updateCart(req, res)` · [L66](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L66-L118) | Validates add/set/remove input. A signed-out positive addition is saved for login. Signed-in edits run in a transaction and return to the cart. |
| Save a visitor’s selection · `(transaction)` · [L88](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L88-L100) | Deletes expired continuations, verifies the dish is orderable, then inserts a browser-bound pending addition with the requested quantity. A missing dish causes a public error. |
| Apply a signed-in edit · `(transaction)` · [L107](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L107-L116) | Calls changeCart for the authenticated customer. A reported quantity or availability problem aborts the transaction. |
| `changeCart(transaction, userId, dishId, qty, replace)` · [L120](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L120-L152) | Locks the user row. Deletes a zero-quantity line or adds/replaces a valid quantity for an orderable dish. Enforces the per-dish cap and increments cart_revision after a successful edit. |
| `resumeCartAdd(transaction, userId, browserKey, token)` · [L154](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L154-L165) | Deletes and returns a matching unexpired pending row for this browser and token. Merges it into the user’s cart once. Returns a cart URL with a notice if it expired, was already consumed, or cannot be applied. |
| `checkout(req, res)` · [L167](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L167-L238) | Validates payment, note and review signature. Invokes the checkout transaction. Redirects to the saved receipt or renders the cart with HTTP 402 after a simulated decline. |
| Checkout transaction · `(transaction)` · [L179](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L179-L230) | Locks the customer, returns any receipt already using that key, and re-reads the cart under shared locks. Checks the review signature and total, saves the order and contact snapshot, clears the cart and advances its revision in one commit. |
| Eligibility of each dish · `(dish)` · [L196](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L196) | Requires every cart line to have an active category and an available dish before a new order can be created. |
| Purchased item · `({ name, price, qty })` · [L216](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/orders.js#L216) | Copies only name, unit price in cents and quantity into each JSONB receipt entry. Later catalogue edits cannot change those values. |

### routes/reservations.js

Serves public availability searches, signed-in confirmation and owner cancellation. The smallestAvailableTable SQL expression compares half-open 90-minute intervals and sorts suitable active tables by seats then ID. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js)

| Function or callback | Behavior and result |
| --- | --- |
| `bookingStart(form)` · [L11](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L11-L24) | Validates local calendar date, offered start, future instant and party size 1–8. Returns a UTC ISO timestamp for SQL. |
| `findSeatings(req, res)` · [L37](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L37-L83) | Validates the search, builds future local slots, queries capacity and renders availability. Issues a fresh request key for confirmation. An unavailable selected slot is cleared and explained. |
| Local start time · `(slot)` · [L60](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L60) | Combines each service time with the requested date in the configured timezone. |
| Future-slot filter · `(dt)` · [L61](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L61) | Keeps candidate starts strictly later than the current instant. |
| SQL timestamp · `(dt)` · [L68](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L68) | Converts candidate Luxon instants to UTC ISO strings for the PostgreSQL array parameter. |
| Display slot · `(r)` · [L70](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L70-L71) | Converts returned database instants back into local HH:mm values for the seating buttons. |
| `reserve(req, res)` · [L85](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L85-L126) | Validates the confirmation fields and optional request key. Runs table allocation and redirects to the customer’s booking number. |
| Allocation transaction · `(transaction)` · [L96](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L96-L124) | Locks bookings, looks up a prior submission, rechecks capacity and overlap, and inserts a confirmed booking on the smallest suitable table. For legacy submissions without a key it checks matching customer, time, party and note. |
| `cancel(req, res)` · [L128](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/reservations.js#L128-L137) | Cancels only the caller’s future confirmed booking by ID. Failure raises a public error. A successful update sends the customer back to reservation history. |

### routes/admin.js

All routes in this module sit behind requireAdmin. The action map connects form names to write handlers and to the list that should open after a successful write. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js)

| Function or callback | Behavior and result |
| --- | --- |
| `dashboard(req, res)` · [L7](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L7-L10) | Builds the staff read model from the request filters and renders the admin layout with the bundled photo choices. |
| `updateOrder({ id, from, status })` · [L12](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L12-L22) | Validates the requested transition and conditionally updates only an order still in the submitted prior state. Cancelling a demo-paid order changes its payment state to demo_refunded in the same SQL update. |
| `updateBooking({ id, status })` · [L24](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L24-L37) | Updates a confirmed booking to cancelled, completed or no_show. Completion and no-show require the 90-minute seating to have ended. A stale or premature change fails. |
| `saveCategory({ name, active })` · [L39](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L39-L46) | Validates and trims a category name. Inserts it or updates its active flag when the name already exists. |
| `saveDish(form)` · [L48](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L48-L91) | Validates the name, description, price, known photo and category. Converts price to cents and inserts or updates a dish. Updating a missing ID raises a public error. |
| `saveTable({ id, seats, active })` · [L93](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L93-L120) | Validates capacity 1–8, interprets the active checkbox and performs the table edit inside a transaction. |
| Table configuration transaction · `(transaction)` · [L96](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L96-L119) | Locks bookings before changing dining-room inventory. Rejects a reduction or deactivation that conflicts with a still-relevant confirmed booking. Inserts new tables or updates an existing ID. |
| `update(req, res)` · [L130](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/routes/admin.js#L130-L146) | Checks the action name, checkbox encoding and required record IDs. Dispatches through the action map and redirects to the relevant staff tab. |

### staff-dashboard.js

Builds the data used by every staff tab. It fetches orders with purchase contacts, bookings with current guest contacts, and dining tables, then derives local-day metrics, queues, filters and record detail in memory. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js)

| Function or callback | Behavior and result |
| --- | --- |
| `matchesStatus(status, filter)` · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L22-L27) | Tests an individual status against the chosen filter, including active orders, non-cancelled bookings and exact states. |
| `availableStatuses(record, isOrder, now)` · [L29](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L29-L40) | Returns permitted actions for the selected record at the given time. For bookings, completion and no-show become available after the seating ends. |
| `staffDashboard(queryRows, query, zone)` · [L42](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L42-L143) | Validates filters, runs shared reads and returns template locals. Loads catalogue lists for the relevant editors, selects the current record and supplies status options. |
| `day(value)` · [L66](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L66-L67) | Converts a database timestamp to a date in the restaurant timezone for comparisons and report buckets. |
| Orders today · `(o)` · [L78](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L78) | Keeps orders placed on the restaurant’s local date, including later cancellations. |
| Bookings today · `(b)` · [L80](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L80) | Keeps bookings starting today whose status is not cancelled. |
| Active tickets · `(o)` · [L83](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L83) | Keeps orders until completed or cancelled, across placement dates. |
| Occupied now · `(b)` · [L87](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L87-L94) | Tests whether a confirmed booking covers the current instant using an inclusive start and exclusive end. |
| Occupied table ID · `(b)` · [L95](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L95) | Extracts assigned table IDs into a Set consumed by the dining-room tiles. |
| Seven-day bucket · `(_, i)` · [L97](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L97-L100) | Builds one local date, weekday label and initial count per reporting day, ending today. |
| Bucket lookup · `(d)` · [L101](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L101) | Pairs each ISO date with its mutable day record so counts can be incremented by date. |
| Visible records · `(record)` · [L107](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L107-L113) | Applies status, date and case-insensitive guest-name or number search to the current queue. |
| Selected record · `(record)` · [L114](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L114) | Finds the order or booking matching the requested detail ID before rendering permitted actions. |
| Upcoming arrival · `(b)` · [L133](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/staff-dashboard.js#L133-L134) | Keeps future or current-start confirmed bookings. The sorted source is sliced to the next four arrivals. |

## Browser interactions

### public/account-validation.js

Shared browser/CommonJS module. Node imports field definitions, form modes and validateAccount. In a browser it attaches listeners to forms marked data-account-form so the same rules can supply immediate feedback. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js)

| Function or callback | Behavior and result |
| --- | --- |
| `isRegistrationEmail(value)` · [L27](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L27-L39) | Checks registration email structure, local-part length, dot-separated atoms and DNS-style domain labels. Returns a boolean. |
| Local email atom · `(part)` · [L35](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L35) | Requires every segment between dots in the local part to match the allowed atom pattern. |
| Domain label · `(part)` · [L37](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L37) | Requires each part of the domain to have valid characters and boundaries. |
| `isPhoneNumber(value)` · [L41](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L41-L49) | Counts phone digits, normalizes parenthesized groups and accepts permitted separators. Returns true only for a supported shape with 7–15 digits. |
| `validateAccount(mode, values)` · [L51](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L51-L94) | Reads fields for login, register or profile mode. Returns a field-to-message map for missing values, lengths, name/phone/email format, password length or confirmation mismatch. |
| `enableAccountValidation(form)` · [L96](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L96-L147) | Configures one account form, retaining server-side messages until the relevant field changes. Controls live feedback, submission, focus and native validation behavior. |
| Previously invalid field · `(name)` · [L101](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L101) | Seeds the touched set from fields the server marked aria-invalid. |
| Original server message · `(name)` · [L105](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L105-L108) | Pairs a previously invalid field with its rendered error text for reuse during browser editing. |
| `refresh()` · [L110](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L110-L125) | Validates FormData, updates aria-invalid and the error text for touched fields, and returns the first invalid field for focus management. |
| First invalid field · `(name)` · [L123](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L123) | Finds the first field in form order whose aria-invalid attribute is true. |
| Field blur · `(event)` · [L126](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L126-L131) | Marks a known field as touched and refreshes its feedback. |
| Field input · `(event)` · [L132](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L132-L137) | Clears the edited field’s stale server error. Changing the password also clears any server confirmation error before refreshing. |
| Account submission · `(event)` · [L138](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L138-L145) | Marks every field as touched, refreshes feedback, and prevents submission and focuses the first field if validation fails. |
| Mark touched · `(name)` · [L139](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/account-validation.js#L139) | Adds each configured field name to the touched set for full-form validation on submit. |

### public/home-gallery.js

Homepage-only slideshow controller. Tracks current index, automatic/manual playback, page visibility, reduced-motion preference, pointer hover and whether the gallery is on screen. Initializes a legacy #menu redirect at script load. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js)

| Function or callback | Behavior and result |
| --- | --- |
| `loadSlide(position)` · [L15](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L15-L22) | Wraps a candidate index into the slide array. Copies a deferred image URL into src the first time the slide is needed. |
| `displaySlide(step)` · [L24](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L24-L32) | Moves forward or backward with wraparound, marks the visible slide, preloads the neighboring image, and updates caption and counter. |
| `isPaused()` · [L34](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L34-L36) | Returns whether playback is explicitly paused, or automatic playback is paused by reduced-motion preference. |
| `updatePlayback()` · [L38](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L38-L49) | Updates the play/pause icon and accessible name. Starts at most one timer while eligible and clears it while hidden, paused, off screen or automatically paused on hover. |
| Playback tick · [L47](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L47) | Advances one slide every 6.5 seconds while the timer is active. |
| Gallery button click · `(event)` · [L52](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L52-L63) | Switches play/pause or steps manually. Explicit play advances immediately. Manual previous/next leaves the slideshow paused. |
| Keyboard focus entry · `(event)` · [L64](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L64-L69) | Pauses when keyboard-visible focus enters the gallery from outside, allowing its controls to be used without automatic movement. |
| Motion preference change · [L73](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L73-L76) | Re-evaluates playback when the system motion preference changes. Enabling reduced motion resets an explicit playing state to automatic. |
| Gallery visibility · `([entry])` · [L80](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home-gallery.js#L80-L87) | Tracks intersection, preloads neighboring slides on entry and reconciles the playback timer. |

### public/menu-motion.js

Progressive enhancement on home and menu pages. Without IntersectionObserver, content remains visible. CSS supplies the animation and respects reduced motion. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/menu-motion.js)

| Function or callback | Behavior and result |
| --- | --- |
| Reveal observer · `(entries)` · [L2](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/menu-motion.js#L2-L8) | Adds the entering class when a tracked element intersects the viewport and stops observing it after the first reveal. |
| Select reveal targets · `(photo)` · [L9](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/menu-motion.js#L9-L11) | Observes only dish photos, the kitchen gallery and visit panel initially positioned below the viewport. |

### public/review-changes.js

Keeps guest controls in sync with unsaved form edits, including a page restored from browser history. The server independently validates checkout and reservation submissions. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js)

| Function or callback | Behavior and result |
| --- | --- |
| `watchReviewInputs(selector, onChange)` · [L1](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js#L1-L9) | Collects matching inputs, subscribes to input and pageshow events, and reports the current dirty state immediately. Empty selections are ignored. |
| `refresh()` · [L4](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js#L4-L5) | Calls the supplied onChange callback with whether any watched value differs from its default. |
| Edited input · `(input)` · [L5](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js#L5) | Compares one field’s current value with defaultValue. |
| Cart review change · `(dirty)` · [L14](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js#L14-L17) | Disables checkout while quantities are unsaved or an item is unavailable and toggles the update reminder. |
| Booking search change · `(dirty)` · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/review-changes.js#L22-L27) | Hides obsolete times and any selected seating while date or party size is dirty, then shows the instruction to recheck availability. |

### public/steppers.js

Finds each .stepper, exposes its enhancement buttons and connects them to a native number input. The underlying input remains usable without scripting. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/steppers.js)

| Function or callback | Behavior and result |
| --- | --- |
| `update()` · [L4](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/steppers.js#L4-L7) | Disables the decrease and increase controls at the numeric input’s min and max respectively. Runs on initialization and after input changes. |
| Quantity button click · [L10](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/steppers.js#L10-L14) | Calls stepUp or stepDown and dispatches a bubbling input event so limits and any review warning refresh together. |

## Worker, build and release

### worker/build.js

Build-time script run by Wrangler. Recreates .worker-build, copies public assets, compiles EJS to an importable module, discovers template locals, and bundles the referenced Fontsource fonts, Lucide icons and their licenses. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js)

| Function or callback | Behavior and result |
| --- | --- |
| Template identifier · `(entry)` · [L26](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L26) | Extracts each free identifier reported by acorn-globals from generated EJS source. |
| Template local filter · `(name)` · [L27](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L27) | Excludes identifiers available on globalThis when constructing a generated render function’s locals list. |
| Renderer entry · `([name, render])` · [L37](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L37) | Serializes the template name and its compiled function into one property in the generated views module. |
| `copyAsset(source, target)` · [L47](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L47-L51) | Creates parent directories beneath the Worker asset root and copies one named source file there. |
| Template file filter · `(name)` · [L74](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L74) | Selects EJS files for icon discovery from the recursive views listing. |
| Template source path · `(name)` · [L75](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/build.js#L75) | Prefixes each selected template path with views so the subsequent scan can read it. |

### worker/index.mjs

Production entry point. Exports PasswordHasher for its binding and runs Express behind Cloudflare’s Node-compatible HTTP adapter on internal port 3000. Uses precompiled views and per-request database setup. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs)

| Function or callback | Behavior and result |
| --- | --- |
| `render(name, locals)` · [L10](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs#L10-L18) | Looks up an exact compiled template name and renders it with locals and a relative include resolver. Unknown views throw an error. |
| Partial include · `(partial, data)` · [L12](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs#L12-L16) | Resolves the child relative to its parent template directory and recursively renders it with parent locals plus any supplied overrides. |
| Worker app configuration · `(app)` · [L21](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs#L21-L41) | Installs the render override, request-scoped database middleware and lazy schema/administrator initialization before the shared routes. |
| `app.render(view, options, callback)` · [L22](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs#L22-L31) | Implements Express’s render callback using merged app locals, response locals and options. Passes either compiled HTML or the thrown rendering error to the callback. |
| First-request initialization · `(req, res, next)` · [L33](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/index.mjs#L33-L40) | Runs schema and optional staff initialization until successful within this isolate, then continues the request. |

### worker/database.mjs

Attaches a pg adapter to the current HTTP request using AsyncLocalStorage. The underlying connection string comes from the HYPERDRIVE binding. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/database.mjs)

| Function or callback | Behavior and result |
| --- | --- |
| `useRequestDatabase(req, res, next)` · [L8](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/database.mjs#L8-L16) | Creates a pool capped at two clients, registers cleanup, records the Cloudflare client address, and runs the rest of the request with the pool’s adapter in scope. |
| Response finish · [L13](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/database.mjs#L13) | Schedules pool.end() through waitUntil so the request-local pool can close after the response completes. |
| `query(...args)` · [L18](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/database.mjs#L18) | Forwards query arguments to the adapter held by the current request context. |
| `transaction(fn)` · [L19](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/database.mjs#L19) | Forwards a transaction callback to the current request’s adapter. postgres.js handles the transaction and client release. |

### worker/passwords.mjs

Wrangler maps #oliva-passwords to this small RPC adapter in production. The accounts module uses the same hash/verify interface as native argon2 on Node. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/passwords.mjs)

| Function or callback | Behavior and result |
| --- | --- |
| `hasher()` · [L3](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/passwords.mjs#L3-L5) | Creates a fresh Durable Object ID and obtains a PASSWORD_HASHERS stub for one password operation. |
| `hash(password)` · [L7](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/passwords.mjs#L7) | Calls the object’s hash method and returns its encoded Argon2id result to the account handler. |
| `verify(encoded, password)` · [L8](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/passwords.mjs#L8) | Passes the stored encoding and candidate password to the object and returns its verification result. |

### worker/password-hasher.mjs

Defines PasswordHasher, the DurableObject class exposed by the Worker. The class computes password hashes. The accounts module stores the resulting encoding in PostgreSQL. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/password-hasher.mjs)

| Function or callback | Behavior and result |
| --- | --- |
| `encode(bytes)` · [L6](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/password-hasher.mjs#L6-L7) | Converts bytes to base64 with trailing padding removed for the encoded hash and salt fields. |
| `hash(password)` · [L12](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/password-hasher.mjs#L12-L23) | Generates a random 16-byte salt. Computes a 32-byte Argon2id digest with 19,456 KiB of memory, two passes and one lane. Returns a versioned encoding including parameters and salt. |
| `verify(encoded, password)` · [L25](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/password-hasher.mjs#L25-L50) | Parses a stored encoding, bounds its cost parameters and digest length, recomputes the candidate hash, and uses a timing-safe comparison. Malformed or unsupported encodings return false. |

### worker/pages.mjs

Post-deployment script run by GitHub Actions. Extracts the deployed origin from Wrangler’s JSONL log, checks four live routes, and writes index.html and 404.html for the Pages artifact. The redirect script retains path, query and fragment. A meta refresh supplies the homepage fallback. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs)

| Function or callback | Behavior and result |
| --- | --- |
| Parse deployment log line · `(line)` · [L9](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs#L9) | Converts one JSONL line into an object for deployment lookup. |
| Latest deploy event · `(entry)` · [L10](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs#L10) | Selects the last record whose type is deploy. |
| Worker URL filter · `(target)` · [L11](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs#L11-L12) | Selects the expected HTTPS oliva-trattoria workers.dev target from the deployment’s targets. |
| `verify(route, expected)` · [L17](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs#L17-L32) | Requests a route with a timeout and verifies both HTTP success and a page-specific marker. Retries up to 12 times with a delay, then fails the release if checks do not pass. |
| Write Pages entry · `(file)` · [L57](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/worker/pages.mjs#L57-L58) | Writes the same generated redirect HTML as the index and 404 files so both root and deep-linked visits have an entry point. |

## Workflow test harness and cases

### test/workflows.test.js

HTTP integration suite using node:test, fetch, a child Node server and a temporary PGlite directory. It preserves cookies and CSRF tokens per simulated browser. All nineteen named test callbacks below ran successfully on the reviewed revision. [Open file](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js)

| Function or callback | Behavior and result |
| --- | --- |
| `start()` · [L27](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L27-L68) | Launches server.js on a free port with an isolated data directory, test staff credentials and external PostgreSQL disabled. Waits for readiness before tests proceed. |
| Child stderr · `(chunk)` · [L43](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L43-L45) | Accumulates server diagnostics to include in a startup failure. |
| Readiness promise · `(resolve, reject)` · [L46](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L46-L67) | Registers timeout, failure, exit and output listeners. Resolves after discovering the assigned port. |
| Startup timeout · [L48](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L48) | Rejects with the accumulated startup log if the server fails to announce readiness in 30 seconds. |
| Child-process error · `(e)` · [L51](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L51-L54) | Clears the startup timer and rejects the readiness promise with the spawn error. |
| Premature exit · `(code)` · [L55](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L55-L58) | Clears the timer and rejects startup with the exit code and captured diagnostics. |
| Port announcement · `(chunk)` · [L59](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L59-L66) | Parses the server’s stdout, sets the loopback origin, clears the timeout and resolves readiness. |
| `stop()` · [L69](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L69-L75) | Terminates a running child and waits for its exit. Used for cleanup and restart tests. |
| `session()` · [L76](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L76-L104) | Creates an independent in-memory browser cookie jar. Returns get/post helpers for the same session. |
| `request(url, fields)` · [L78](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L78-L102) | Sends a GET or form POST with cookies and the stored CSRF token. Captures Set-Cookie, leaves redirects visible and returns status, location and HTML. |
| Serialize a cookie · `([k, v])` · [L80](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L80) | Formats one key/value pair for the request’s Cookie header. |
| `get(url)` · [L103](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L103) | Issues a session request without fields, selecting GET. |
| `field(html, name)` · [L105](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L105-L109) | Extracts a named hidden input value from response HTML. Fails the test when expected input is absent. |
| `guest()` · [L110](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L110-L122) | Opens registration, creates a distinct customer with the test password, checks the redirect and returns that customer’s signed-in session. |
| `login(email)` · [L123](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L123-L128) | Opens login, posts the chosen email and test password, asserts success and returns the authenticated browser session. |
| `add(client, qty = 1, id = 1)` · [L129](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L129-L132) | Adds a dish and quantity through HTTP, then returns the cart’s current hidden review signature. |
| `booking(guests, slot)` · [L133](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L133-L138) | Builds a future booking form with party size, slot and a fresh request UUID. |
| `orderId(result)` · [L139](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L139-L142) | Asserts the checkout redirect and extracts its order number from the receipt URL. |
| Suite setup · [L143](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L143-L161) | Creates a temporary database with legacy users and orders, inserts a legacy receipt, closes the fixture database, starts the app and signs in the seeded admin and legacy guest. |
| Suite teardown · [L162](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L162-L165) | Stops the process and removes its temporary data directory. |
| Legacy receipt · [L167](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L167-L171) | Loads a pre-migration receipt after startup and asserts that its dish and pay-at-pickup label survive. |
| Customer access and logout · [L172](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L172-L183) | Creates a guest, checks staff access returns 403, edits and re-reads contact details, then signs out and checks the account redirect. |
| Landing page and menu · [L184](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L184-L199) | Verifies home links to menu and reservations, ordering controls appear on the menu, and a legacy filtered root URL redirects with its parameters. |
| Category, search and detail · [L200](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L200-L211) | Tests matching and mismatched category/search pairs and verifies the public dish page’s description. |
| Cart limits and removal · [L212](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L212-L220) | Fills a line to 99, rejects overflow and a blank replacement, removes the item and verifies empty checkout fails. |
| Decline, approval, retry and refund · [L221](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L221-L277) | Verifies decline preserves the note and signature, two simultaneous approvals resolve to one receipt, replay leaves a new cart intact, and staff cancellation records a simulated refund. |
| Kitchen progression · [L278](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L278-L314) | Places a pay-at-pickup order, rejects an illegal jump, verifies each allowed state on the guest receipt and checks terminal behavior. |
| Stale reviews and historical price · [L315](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L315-L362) | Changes a dish price and rejects an old review. Checks out at the revised price, deactivates a category to block a later checkout, then verifies the old receipt still has its purchase price. |
| Booking race, ownership and release · [L363](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L363-L389) | Two customers request the single eight-seat table. Checks one confirmation, an adjacent seating, cancellation ownership, and availability after cancellation. |
| Results of the race · `(r)` · [L370](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L370) | Extracts both HTTP statuses so the test can assert the exact pair of outcomes. |
| Identify the winner · `(r)` · [L371](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L371) | Finds the redirect response to associate the successful booking with its owner and the other guest. |
| Reservation retry · [L390](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L390-L407) | Exercises duplicate confirmation where multiple tables could fit. Verifies the retry resolves to the original booking. |
| Restart and checkout replay · [L408](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L408-L417) | Restarts the server using the same data directory and cookie jar. Resubmits the original checkout and verifies the same order and simulated payment label. |
| Purchase contact history · [L419](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L419-L430) | Edits the profile after purchase and verifies the staff ticket still shows the original pickup name and phone. |
| Staff catalogue and capacity · [L432](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L432-L471) | Creates a category and dish and verifies public visibility and price. Deactivates the category, then reduces table capacity and checks the eight-person search loses its slots. |
| Staff reservation filters · [L473](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L473-L494) | Rejects premature completion, cancels a confirmed booking, then compares cancelled and non-cancelled drill-down results for the same date. |
| Registration and profile validation · [L496](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L496-L563) | Exercises invalid and duplicate input, password confirmation, preserved contact values and Unicode names. Checks valid profile edits and that rejected values were not persisted. |
| Invalid guest inputs · [L565](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L565-L610) | Sends bad cart, checkout, reservation and search/filter values. Checks error responses and that the previously reviewed cart remains intact. |
| Invalid staff inputs · [L612](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L612-L656) | Exercises invalid dish, table, category and filter values, checking that rejected edits leave the relevant records unchanged. |
| Continuation after sign-in · [L658](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L658-L690) | Saves a visitor’s three servings, retries a failed sign-in, submits two valid sign-ins concurrently and verifies the cart contains three. A later signed-out addition merges correctly. |
| Both login responses · `(res)` · [L677](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L677) | Checks each concurrent login returns a redirect. |
| Addition applied · `(res)` · [L678](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L678) | Requires at least one concurrent login response to point directly to the cart after the saved addition. |
| Continuation after registration · [L692](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/test/workflows.test.js#L692-L732) | Carries a quick add through a confirmation-password error and successful registration. Checks a later addition at the 99-serving cap produces a notice and preserves quantity. |

## Templates and inline functions

The Node runtime loads these EJS files from disk. The Worker build compiles the same files. Each entry identifies the page or parent that supplies the data and the form or partial that uses it.

### views/site.ejs

Guest shell for all public and customer handlers. Receives page, user, count, csrf and route-specific locals. Builds the header, navigation, footer, page-specific CSS and scripts. Includes home/menu directly or the selected guest partial. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/site.ejs)

- **icon(name)**. Returns a decorative local SVG image tag for a known icon. The adjacent token value provides a sanitized hidden CSRF field to guest forms. [L18](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/site.ejs#L18)

### views/admin.ejs

Staff shell for routes/admin.dashboard. Uses tab, lists, selected record, status options and user data. Renders the sidebar, date/status/name filters, details, editors and logout form. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/admin.ejs)

- **icon(name)**. Builds decorative icon markup for the staff shell. [L13](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/admin.ejs#L13)
- **link(target, params = {})**. Serializes the staff tab and optional filters with URLSearchParams. Metrics and list rows reuse the resulting URL. [L14](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/admin.ejs#L14)

### views/home.ejs

Landing page for GET /. Receives ten gallery slides and the first and last seating labels. Introduces the restaurant and links to menu and reservations. Gallery controls start hidden until the browser controller initializes. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/home.ejs)

- **Gallery iteration**. Turns each slide and its index into figure markup, alt text and visible state. Defers the later image URLs for the controller. [L20](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/home.ejs#L20)

### views/menu.ejs

Catalogue for GET /menu. Combines search, active-category links, pictured dish cards, detail links and single-serving POSTs to /cart/:id. Preserves the other filter when changing search or category. Offers recovery on zero results. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/menu.ejs)

- **Category name projection**. Extracts each category name to build the chip list with an additional all-dishes entry. [L11](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/menu.ejs#L11)

### views/error.ejs

Standalone error screen used by handleError. Receives the public message and a server-selected return path, announces the message and labels the route back to the relevant workflow. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/error.ejs)

### views/stepper.ejs

Reusable quantity or party-size control. Parent passes id, label, name, min, max and value. Outputs a labeled number input and two enhancement buttons bound by public/steppers.js. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/stepper.ejs)

### views/guest/auth.ejs

Login and registration forms. page selects the form mode and destination. Emits CSRF and next fields, renders account-fields, explains pending cart additions and preserves the continuation when switching modes. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/auth.ejs)

### views/guest/account-fields.ejs

Shared partial for register, login and profile. Reads form mode, entered values, accountFields and fieldErrors. Generates the proper label, autocomplete, maxlength and accessible error target. Leaves password values blank on re-render. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/account-fields.ejs)

### views/guest/account.ejs

Customer workspace. Orders display purchased items, progress, total and payment. Reservations show seating and eligible cancellation. The profile tab posts name and phone to /profile. Each collection comes from an account-scoped query. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/account.ejs)

- **Cancellation submit handler**. Calls the browser confirmation dialog. Its boolean result determines whether the form posts to /cancel/:id. The server separately enforces ownership and timing. [L81](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/account.ejs#L81)

### views/guest/cart.ejs

Renders showCart output. Empty carts link to the menu. Populated carts have per-item update and removal forms, a server-calculated summary, payment selector, note, review signature and checkout action. Declines and unavailable items display in context. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/cart.ejs)

### views/guest/dish.ejs

Single catalogue item. Receives dish with category, price, description, photo and availability. A stepper and POST to /cart/:id select servings. An unavailable dish disables the add button. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/dish.ejs)

### views/guest/reserve.ejs

Availability, selection and confirmation view. GET forms check date/party and select a start. A signed-in customer posts the request key, slot and special request. Visitors get a login link preserving the selected seating. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/guest/reserve.ejs)

### views/staff/overview.ejs

Consumes dashboard totals, seven daily buckets, tables, the occupied-table Set and service queues. Links each metric, chart column, table and arrival to its drill-down. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/overview.ejs)

- **Guest-count reducer**. Sums party sizes across today’s non-cancelled bookings for the guests-booked metric. [L3](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/overview.ejs#L3)
- **Chart count projection**. Extracts daily counts to compute the maximum used to scale bar heights. [L21](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/overview.ejs#L21)

### views/staff/record.ejs

Selected order or reservation detail. Displays receipt/contact/payment or seating/party/table/requests. When statusOptions is nonempty the form posts the record ID, prior state and chosen next state to the correct admin action. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/record.ejs)

### views/staff/records.ejs

Shared queue table. Receives kind, items, link and an empty message. Builds record links and displays status and total for an order, or start time, table number and status for a booking. Used by both the overview and filtered lists. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/records.ejs)

### views/staff/categories.ejs

Iterates current categories plus an empty creation row. Forms post name and active flag to /admin/category. Existing names are read-only. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/categories.ejs)

### views/staff/menu.ejs

Iterates dishes plus a blank editor. Posts name, description, price, category, bundled photo and availability to /admin/dish. An existing ID edits a dish. A blank ID creates it. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/menu.ejs)

### views/staff/tables.ejs

Iterates current tables plus a new-table form. Displays the generated table ID, seats and active flag. The /admin/table handler checks conflicting assignments before saving. [Open template](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/views/staff/tables.ejs)

## Styles, configuration and project files

| File | Role and consumer |
| --- | --- |
| [public/style.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/style.css) | Base guest typography, navigation, grid and dish cards. Includes responsive menu breakpoints, reduced-motion rules, form focus and number-stepper styling. Loaded by the guest shell. |
| [public/home.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/home.css) | Landing-specific hero, shared page width, kitchen story/gallery and visit panel. Controls gallery alignment, responsive stacking and motion under the user’s motion preference. |
| [public/guest.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/guest.css) | Responsive task-oriented layouts for authentication, dish detail, cart, reservation, receipt and profile. Includes inline error, progress and small-screen layout styles. |
| [public/admin.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/admin.css) | Staff-only design system for sidebar navigation, metrics, bar chart, table plan, activity queues, record detail and editors. Media queries reflow the workspace on narrower screens. |
| [public/palette.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/palette.css) | Defines shared color and textured background variables used by the landing page, customer forms and staff dashboard. Uses the local grain texture in background layers. |
| [public/corners.css](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/corners.css) | Defines common radius tokens and applies them to controls, cards, images and large panels across guest and staff screens. Includes responsive radius adjustments. |
| [.github/workflows/publish.yml](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/.github/workflows/publish.yml) | Publish workflow for main or manual dispatch. Worker job installs Node 24 dependencies, runs tests, deploys, verifies live routes and uploads a Pages artifact. Dependent Pages job publishes the redirect. |
| [wrangler.jsonc](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/wrangler.jsonc) | Worker entry point, compatibility date and Node compatibility flag, build command, static asset directory, module aliases, Hyperdrive binding, password Durable Object and its class migration. |
| [package.json](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/package.json) | Application identity, npm start/dev/test/deploy commands, runtime and development dependencies. Local import aliases select the Node database and native Argon2 implementations. |
| [package-lock.json](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/package-lock.json) | Resolved dependency tree and integrity metadata for reproducible npm ci installs. Used by developers and the deployment workflow. |
| [.gitignore](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/.gitignore) | Excludes installed dependencies, local application data, environment files, Wrangler state and generated Worker builds from version control. |
| [README.md](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/README.md) | Quick start, staff seeding, service defaults, simulated payments, photo credits and deployment setup. The workspace edition also links the project documentation. |
| [LICENSE](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/LICENSE) | MIT license for the repository source. The font license and individual photo attributions are recorded separately. |
| [public/type/LICENSE.txt](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/type/LICENSE.txt) | License and copyright for the bundled Barlow font family. Shipped alongside the font as a public asset. |
| [public/type/barlow.woff2](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/type/barlow.woff2) | Locally bundled display font. The guest stylesheet registers it under the Board font-face name. |
| [public/dining-room.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/dining-room.jpg) | Dining-room photograph shared by the landing hero, authentication layout and reservation screen. |
| [public/grain.png](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/grain.png) | Repeating texture referenced by palette.css to create the background finishes. |

## Dish photography

Each file below has a matching photo key in the catalogue seeds. The dish, menu and cart templates resolve that key to a local JPEG. The staff editor uses the same lookup. The kitchen gallery uses the subset marked in the last column. [Photo lookup and gallery selection](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/menu-seed.js#L246)

| File | Seeded dish | Category | In gallery |
| --- | --- | --- | --- |
| [public/arancini.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/arancini.jpg) | Arancini al Formaggio | Starters | Yes |
| [public/burrata.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/burrata.jpg) | Burrata al Pomodoro | Starters | — |
| [public/cannoli.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/cannoli.jpg) | Cannoli al Pistacchio | Desserts | — |
| [public/caprese.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/caprese.jpg) | Insalata Caprese | Salads | Yes |
| [public/ceci.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/ceci.jpg) | Ceci al Rosmarino | Starters | — |
| [public/coppa.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/coppa.jpg) | Coppa al Cioccolato | Desserts | — |
| [public/costine.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/costine.jpg) | Costine al Forno | Grill | — |
| [public/crostatine.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/crostatine.jpg) | Crostatine alla Frutta | Desserts | — |
| [public/dessert.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/dessert.jpg) | Tiramisù | Desserts | Yes |
| [public/diavola.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/diavola.jpg) | Diavola | Pizza | — |
| [public/focaccia.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/focaccia.jpg) | Focaccia al Rosmarino | Starters | Yes |
| [public/formaggi.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/formaggi.jpg) | Quattro Formaggi | Pizza | — |
| [public/funghi.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/funghi.jpg) | Pizza ai Funghi | Pizza | — |
| [public/gamberi.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/gamberi.jpg) | Gamberi alla Griglia | Grill | Yes |
| [public/gnocchi.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/gnocchi.jpg) | Gnocchi ai Funghi | Pasta | — |
| [public/hero.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/hero.jpg) | Tagliatelle della Casa | Pasta | Yes |
| [public/lasagne.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/lasagne.jpg) | Lasagne al Forno | Pasta | — |
| [public/melograno.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/melograno.jpg) | Insalata Melograno | Salads | — |
| [public/panna-cotta.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/panna-cotta.jpg) | Panna Cotta ai Frutti di Bosco | Desserts | Yes |
| [public/parma.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/parma.jpg) | Pizza Parma | Pizza | — |
| [public/pasta.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/pasta.jpg) | Pesto Genovese | Pasta | — |
| [public/penne-ragu.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/penne-ragu.jpg) | Penne al Ragù | Pasta | — |
| [public/pistacchio.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/pistacchio.jpg) | Torta al Pistacchio | Desserts | — |
| [public/pizza.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/pizza.jpg) | Margherita | Pizza | Yes |
| [public/pollo.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/pollo.jpg) | Pollo alla Griglia | Grill | — |
| [public/pomodoro.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/pomodoro.jpg) | Spaghetti al Pomodoro | Pasta | — |
| [public/primavera.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/primavera.jpg) | Penne Primavera | Pasta | — |
| [public/quinoa.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/quinoa.jpg) | Insalata di Quinoa | Salads | — |
| [public/ravioli.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/ravioli.jpg) | Ravioli di Ricotta | Pasta | Yes |
| [public/salad.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/salad.jpg) | Insalata di Stagione | Salads | — |
| [public/salmone.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/salmone.jpg) | Salmone agli Agrumi | Grill | Yes |
| [public/toast.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/toast.jpg) | Crostini Verde | Starters | — |
| [public/trifolati.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/trifolati.jpg) | Funghi Trifolati | Starters | — |
| [public/zuppa.jpg](https://github.com/fl1034/web/blob/1e24062c3c8bbea04f588c22d5f44904ca1c1f41/public/zuppa.jpg) | Zuppa di Pomodoro | Starters | — |

## Documentation files

The [project guide](project-guide.md) explains the architecture, schema, demonstration and operating limits. Its [PDF edition](Oliva-Trattoria-Project-Guide.pdf) embeds the figures. The [requirements checklist](requirements-checklist.md) is the review companion to this code reference. Both reference documents also have printable PDF editions in this directory.

| Guide figure | Content |
| --- | --- |
| [architecture.svg](figures/architecture.svg) | Release path and production request path. |
| [relationships.svg](figures/relationships.svg) | Foreign keys between application tables. |
| [seating-timeline.svg](figures/seating-timeline.svg) | Conflicting and adjacent 90-minute seatings. |
| [landing.webp](figures/landing.webp) | Homepage introduction and hero. |
| [menu.webp](figures/menu.webp) | Menu categories and dish cards. |
| [registration.webp](figures/registration.webp) | Registration fields and password confirmation. |
| [checkout.webp](figures/checkout.webp) | Cart, payment choice and quantity summary. |
| [receipt.webp](figures/receipt.webp) | Customer’s saved order and progress. |
| [dashboard.webp](figures/dashboard.webp) | Staff service overview and tables. |
| [staff-order.webp](figures/staff-order.webp) | Staff ticket for the customer receipt. |
| [seatings.webp](figures/seatings.webp) | Selected start and reservation confirmation form. |
| [booking.webp](figures/booking.webp) | Confirmed booking in guest history. |
