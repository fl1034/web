# Oliva Trattoria

A single-restaurant website for pickup orders, table reservations and restaurant administration. The Express app serves EJS pages, local food photography, Lucide icons and locally hosted fonts.

The [documentation folder](docs/) contains the illustrated project guide, requirements checklist, and file and function reference. Each guide is available in Markdown and PDF.

## Run locally

Use Node.js 24, run `npm ci`, then `npm start`. Open port 3000. Use `npm run dev` for automatic restart during development. PORT overrides the port.

By default the app runs embedded PostgreSQL through PGlite and persists data in .data/. Use one application process per data directory. DATA_DIR selects another directory. To use a separate PostgreSQL server, set DATABASE_URL to a connection string for a dedicated database with permission to create tables. Startup creates the schema and seeds a menu and dining tables.

## Access

The public homepage introduces the restaurant, kitchen, and daily seatings. Visitors can browse and search the pickup menu at `/menu`. Register a customer account to order, reserve and view personal records. To create an administrator, set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) before starting the server. Choose an unused email. Remove the seed credentials from the environment after creating the account.

Sign in as a customer at `/login`. For the staff dashboard, open **Staff workspace** in the footer or go to `/admin`. You can keep both roles open in separate tabs in one browser. Each has its own session and sign-out button.

The menu uses Canadian dollars. Pay at pickup is the default. Demo payments are also available at checkout. Service times use America/Regina by default, configurable through RESTAURANT_ZONE. Tables seat up to eight, with 90-minute bookings beginning every half hour from 11:00 to 20:30.

## Automatic customer updates

To see the two sides of an order, leave the customer's **Account → Pickup orders** open in one tab and change that order's status in the staff dashboard in another. The receipt updates in place. The customer's **Reservations** tab likewise shows a staff cancellation. Both tabs retain their respective sign-ins.

While visible, the order history, reservation history, menu, dish details, cart and seating search check for changes every five seconds. Returning to a tab triggers an immediate check. Unchanged pages receive an empty HTTP 204 response. Changed pages update the affected content while preserving unfinished quantities and notes. A cart price change requires customer review before checkout.

## Photography

Photographs are served locally from `public/`. The original six dish photographs are from Unsplash. Their photo IDs are photo-1551183053-bf91a1d81141, photo-1574071318508-1cdbab80d002, photo-1473093295043-cdd812d0e601, photo-1512621776951-a57141f2eefd, photo-1571877227200-a0d98ea607e9 and photo-1482049016688-2d3e1b311543.

The dining-room image on account access and reservation pages is Unsplash photo-1517248135467-4c7edcad34c4.

## Simulated payments

At checkout, leave **Pay at pickup** selected or choose a test payment. **Test payment · approved** saves the order and shows a simulated payment on the guest receipt and staff ticket. **Test payment · declined** leaves the cart and note available to retry. Cancelling a simulated paid order records a simulated refund. All totals are calculated on the server in CAD cents. The simulator runs locally without payment credentials, card numbers or bank transactions.

Run `npm test` for the workflow checks. They start the application with a temporary embedded database and isolated accounts.

Additional menu photography (Unsplash):

- Pizza ai Funghi — [photo](https://images.unsplash.com/photo-1565299624946-b28f40a0ae38)
- Ceci al Rosmarino — [photo](https://images.unsplash.com/photo-1515543904379-3d757afe72e4)
- Penne al Ragù — [photo](https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9)
- Insalata Melograno — [photo](https://images.unsplash.com/photo-1511690743698-d9d85f2fbf38)
- Pollo alla Griglia — [photo](https://images.unsplash.com/photo-1555939594-58d7cb561ad1)
- Torta al Pistacchio — [photo](https://images.unsplash.com/photo-1565958011703-44f9829ba187)
- Diavola — [photo](https://images.unsplash.com/photo-1513104890138-7c749659a591)
- Zuppa di Pomodoro — [photo](https://images.unsplash.com/photo-1547592166-23ac45744acd)
- Penne Primavera — [photo](https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb)
- Insalata di Quinoa — [photo](https://images.unsplash.com/photo-1546069901-ba9599a7e63c)
- Costine al Forno — [photo](https://images.unsplash.com/photo-1544025162-d76694265947)
- Coppa al Cioccolato — [photo](https://images.unsplash.com/photo-1563805042-7684c019e1cb)
- Quattro Formaggi — [photo](https://images.unsplash.com/photo-1595708684082-a173bb3a06c5)
- Funghi Trifolati — [photo](https://images.unsplash.com/photo-1505253758473-96b7015fcd40)
- Spaghetti al Pomodoro — [photo](https://images.unsplash.com/photo-1551892374-ecf8754cf8b0)
- Crostatine alla Frutta — [photo](https://images.unsplash.com/photo-1495147466023-ac5c588e2e94)

Additional dish photography from Pexels

- [Focaccia al Rosmarino](https://www.pexels.com/photo/33657315/)
- [Gnocchi ai Funghi](https://www.pexels.com/photo/8753670/)
- [Pizza Parma](https://www.pexels.com/photo/16677736/)
- [Insalata Caprese](https://www.pexels.com/photo/5639959/)
- [Salmone agli Agrumi](https://www.pexels.com/photo/14537684/)
- [Panna Cotta ai Frutti di Bosco](https://www.pexels.com/photo/3301907/)
- [Arancini al Formaggio](https://www.pexels.com/photo/5056867/)
- [Lasagne al Forno](https://www.pexels.com/photo/31119092/)
- [Gamberi alla Griglia](https://www.pexels.com/photo/38958996/)
- [Burrata al Pomodoro](https://www.pexels.com/photo/29380175/)
- [Ravioli di Ricotta](https://www.pexels.com/photo/34565210/)
- [Cannoli al Pistacchio](https://www.pexels.com/photo/27305278/)

## Publish on Cloudflare Workers

The `Publish Oliva Trattoria` workflow deploys the Worker, checks the live homepage, menu, reservations and login, then publishes a GitHub Pages link to it. Add `CLOUDFLARE_API_TOKEN` in GitHub under Settings → Secrets and variables → Actions → Repository secrets. Use a Cloudflare Workers deployment token scoped to the account that owns the Hyperdrive configuration. If the token can access several accounts, set the repository variable `CLOUDFLARE_ACCOUNT_ID` to the target account ID. The repository uses GitHub Actions as its Pages source.

The Worker uses the `HYPERDRIVE` binding in `wrangler.jsonc`. Hyperdrive stores the database credentials. Disable Hyperdrive query caching for this application's cart, sessions and bookings. The first request initializes the PostgreSQL schema and seeds the menu. A SQLite-backed Durable Object computes Argon2id hashes. Accounts and password hashes are stored in PostgreSQL. To create a staff account, set the optional Worker secrets `ADMIN_EMAIL` and `ADMIN_PASSWORD` to a new email and a strong password before initialization or a new deployment.

Run `npx wrangler deploy --dry-run` to build locally. For local Worker development, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to a disposable PostgreSQL database and run `npx wrangler dev`.
