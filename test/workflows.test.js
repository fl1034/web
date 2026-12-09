const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");
const { DateTime } = require("luxon");
const argon = require("argon2");

const root = path.resolve(__dirname, "..");
const password = randomUUID();
const email = "host@example.test";
const visitDate = DateTime.now()
  .setZone("America/Regina")
  .plus({ days: 3 })
  .toISODate();
let data,
  child,
  origin,
  admin,
  legacy,
  serial = 0;

async function start() {
  child = spawn(process.execPath, ["server.js"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      PORT: "0",
      NODE_ENV: "test",
      RESTAURANT_ZONE: "America/Regina",
      DATABASE_URL: "",
      DATA_DIR: data,
      ADMIN_EMAIL: email,
      ADMIN_PASSWORD: password,
    },
  });
  let log = "";
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Startup timeout: " + log)),
      30000,
    );
    child.once("error", (e) => {
      clearTimeout(timeout);
      reject(e);
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error("Server exited " + code + ": " + log));
    });
    child.stdout.on("data", (chunk) => {
      const port = String(chunk).match(/Oliva listening on port (\d+)/)?.[1];
      if (port) {
        origin = "http://127.0.0.1:" + port;
        clearTimeout(timeout);
        resolve();
      }
    });
  });
}
async function stop() {
  if (child && child.exitCode === null && !child.signalCode) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
}
function session(cookies = new Map()) {
  async function request(url, fields, extraHeaders = {}) {
    const headers = {
      ...extraHeaders,
      cookie: [...cookies].map(([k, v]) => k + "=" + v).join("; "),
    };
    const response = await fetch(origin + url, {
      redirect: "manual",
      headers,
      method: fields ? "POST" : "GET",
      body: fields
        ? new URLSearchParams({
            csrf: cookies.get("oliva_csrf") || "",
            ...fields,
          })
        : undefined,
    });
    for (const entry of response.headers.getSetCookie()) {
      const [k, v] = entry.split(";")[0].split("=");
      cookies.set(k, v);
    }
    return {
      status: response.status,
      location: response.headers.get("location"),
      html: await response.text(),
    };
  }
  return { get: (url, headers) => request(url, undefined, headers), post: request };
}
function field(html, name) {
  const match = html.match(new RegExp('name="' + name + '" value="([^"]+)"'));
  assert.ok(match, "Expected field " + name);
  return match[1];
}
async function guest() {
  const client = session();
  await client.get("/register");
  const reg = await client.post("/register", {
    email: "guest" + ++serial + "@example.test",
    password,
    name: "Guest",
    confirmPassword: password,
    phone: "3065550142",
  });
  assert.equal(reg.status, 303);
  return client;
}
async function login(email) {
  const client = session();
  await client.get("/login");
  assert.equal((await client.post("/login", { email, password })).status, 303);
  return client;
}
async function add(client, qty = 1, id = 1) {
  assert.equal((await client.post("/cart/" + id, { qty })).status, 303);
  return field((await client.get("/cart")).html, "sig");
}
const booking = (guests, slot) => ({
  date: visitDate,
  guests,
  slot,
  requestKey: randomUUID(),
});
function orderId(result) {
  assert.equal(result.status, 303);
  return result.location.match(/order=(\d+)#receipt/)[1];
}
before(async () => {
  data = await mkdtemp(path.join(tmpdir(), "oliva-workflows-"));
  const db = new PGlite(data);
  await db.exec(
    "create table users(id serial primary key,email text unique,name text,phone text,hash text,admin boolean default false); create table orders(id serial primary key,uid int references users,items jsonb,total int,status text,created timestamptz default now(),note text)",
  );
  await db.query(
    "insert into users(email,name,phone,hash) values('legacy@example.test','Legacy Guest','3065550100',$1)",
    [await argon.hash(password)],
  );
  await db.query(
    "insert into orders(uid,items,total,status) values(1,$1,1800,'completed')",
    [JSON.stringify([{ name: "Legacy pizza", price: 1800, qty: 1 }])],
  );
  await db.close();
  await start();
  admin = await login(email);
  legacy = await login("legacy@example.test");
});
after(async () => {
  await stop();
  if (data) await rm(data, { recursive: true, force: true });
});

test("older receipts remain readable after the payment migration", async () => {
  const { html } = await legacy.get("/account");
  assert.match(html, /Legacy pizza/);
  assert.match(html, /Pay at pickup/);
});
test("accounts, profile editing, sign-out and staff-only access", async () => {
  const client = await guest();
  assert.equal((await client.get("/admin")).status, 403);
  assert.equal(
    (await client.post("/profile", { name: "New guest", phone: "3065550199" }))
      .status,
    303,
  );
  assert.match((await client.get("/account?tab=profile")).html, /3065550199/);
  assert.equal((await client.post("/logout", {})).status, 303);
  assert.equal((await client.get("/account")).status, 303);
});
test("the public homepage introduces the restaurant and leads to menu and reservations", async () => {
  const client = session();
  const home = await client.get("/");
  assert.equal(home.status, 200);
  assert.match(home.html, /id="welcome-title"/);
  assert.match(home.html, /href="\/menu"/);
  assert.match(home.html, /href="\/reserve"/);
  assert.doesNotMatch(home.html, /Add to cart|Search dishes/);
  const menu = await client.get("/menu");
  assert.equal(menu.status, 200);
  assert.match(menu.html, /Add to cart/);
  assert.doesNotMatch(menu.html, /id="welcome-title"/);
  const bookmark = await client.get("/?category=Pasta&q=Pesto");
  assert.equal(bookmark.status, 301);
  assert.equal(bookmark.location, "/menu?category=Pasta&q=Pesto");
});
test("menu categories, search and item pages agree", async () => {
  const client = session();
  assert.match(
    (await client.get("/menu?category=Pasta&q=Pesto")).html,
    /<h2>Pesto Genovese<\/h2>/,
  );
  assert.doesNotMatch(
    (await client.get("/menu?category=Pizza&q=Pesto")).html,
    /<h2>Pesto Genovese<\/h2>/,
  );
  assert.match((await client.get("/dish/2")).html, /Basil pesto/);
});
test("cart quantity limits, removal and empty checkout", async () => {
  const client = await guest();
  const sig = await add(client, 99);
  assert.equal((await client.post("/cart/1", { qty: 1 })).status, 400);
  assert.equal((await client.post("/cart/1", { set: 1, qty: "" })).status, 400);
  assert.equal((await client.post("/cart/1", { qty: 0 })).status, 303);
  assert.equal((await client.post("/checkout", { sig })).status, 400);
  assert.match((await client.get("/cart")).html, /Your bag is empty/);
});
test("decline preserves cart and note; approval creates one paid receipt on concurrent retry", async () => {
  const client = await guest(),
    sig = await add(client, 2);
  const fields = { sig, note: "Cut into slices" };
  const declined = await client.post("/checkout", {
    ...fields,
    payment: "test_declined",
  });
  assert.equal(declined.status, 402);
  assert.match(declined.html, /Test payment declined/);
  assert.match(declined.html, /Cut into slices/);
  assert.equal(field(declined.html, "sig"), sig);
  assert.match((await client.get("/account")).html, /No pickup orders yet/);
  const approved = { ...fields, payment: "test_approved" };
  const [a, b] = await Promise.all([
    client.post("/checkout", approved),
    client.post("/checkout", approved),
  ]);
  const id = orderId(a);
  assert.equal(orderId(b), id);
  const receipt = (await client.get(a.location)).html;
  assert.match(receipt, /Paid · simulated payment/);
  assert.match(receipt, /\$36\.00/);
  assert.equal((receipt.match(/class="orderTicket"/g) || []).length, 1);
  const newSig = await add(client, 2);
  assert.notEqual(newSig, sig);
  assert.equal(orderId(await client.post("/checkout", approved)), id);
  assert.equal(field((await client.get("/cart")).html, "sig"), newSig);
  assert.match(
    (await admin.get("/admin?tab=orders&id=" + id)).html,
    /Paid · simulated payment/,
  );
  assert.equal(
    (
      await admin.post("/admin/order", {
        id,
        from: "placed",
        status: "cancelled",
      })
    ).status,
    303,
  );
  assert.match(
    (await client.get(a.location)).html,
    /Refunded · simulated payment/,
  );
  assert.equal(
    (
      await admin.post("/admin/order", {
        id,
        from: "placed",
        status: "cancelled",
      })
    ).status,
    400,
  );
});
test("pay-at-pickup and the kitchen status sequence work end to end", async () => {
  const client = await guest(),
    sig = await add(client);
  const result = await client.post("/checkout", { sig });
  const id = orderId(result);
  assert.match((await client.get(result.location)).html, /Pay at pickup/);
  assert.equal(
    (await admin.post("/admin/order", { id, from: "placed", status: "ready" }))
      .status,
    400,
  );
  for (const [from, status] of [
    ["placed", "confirmed"],
    ["confirmed", "preparing"],
    ["preparing", "ready"],
    ["ready", "completed"],
  ]) {
    assert.equal(
      (await admin.post("/admin/order", { id, from, status })).status,
      303,
    );
    assert.match(
      (await client.get(result.location)).html,
      new RegExp('class="status">' + status),
    );
  }
  assert.equal(
    (
      await admin.post("/admin/order", {
        id,
        from: "completed",
        status: "cancelled",
      })
    ).status,
    400,
  );
});
test("price and availability changes require review and cannot alter older receipts", async () => {
  const client = await guest();
  const old = await add(client, 1, 2);
  const dish = {
    id: 2,
    name: "Pesto Genovese",
    category: "Pasta",
    description: "Basil pesto",
    photo: "pasta",
    price: "24.50",
    active: "on",
  };
  assert.equal(
    (await admin.post("/admin/dish", { ...dish, price: "" })).status,
    400,
  );
  assert.equal((await admin.post("/admin/dish", dish)).status, 303);
  assert.equal(
    (await client.post("/checkout", { sig: old, payment: "test_approved" }))
      .status,
    400,
  );
  const sig = field((await client.get("/cart")).html, "sig");
  const done = await client.post("/checkout", { sig });
  orderId(done);
  await add(client, 1, 2);
  assert.equal(
    (await admin.post("/admin/category", { name: "Pasta" })).status,
    303,
  );
  const unavailable = await client.get("/cart");
  assert.match(unavailable.html, /Remove unavailable items/);
  assert.equal(
    (await client.post("/checkout", { sig: field(unavailable.html, "sig") }))
      .status,
    400,
  );
  assert.equal(
    (await admin.post("/admin/category", { name: "Pasta", active: "on" }))
      .status,
    303,
  );
  assert.equal(
    (await admin.post("/admin/dish", { ...dish, price: "22.00" })).status,
    303,
  );
  assert.match((await client.get(done.location)).html, /\$24\.50/);
});
test("simultaneous bookings for the only eight-seat table, adjacent seating, cancellation and ownership", async () => {
  const a = await guest(),
    b = await guest();
  const attempts = await Promise.all([
    a.post("/reserve", booking(8, "11:00")),
    b.post("/reserve", booking(8, "11:00")),
  ]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [303, 400]);
  const win = attempts.findIndex((r) => r.status === 303);
  const owner = [a, b][win],
    other = [b, a][win];
  const id = attempts[win].location.match(/booking=(\d+)/)[1];
  const options = (await other.get("/reserve?guests=8&date=" + visitDate)).html;
  assert.doesNotMatch(options, /name="slot" value="12:00"/);
  assert.match(options, /name="slot" value="12:30"/);
  assert.equal((await other.post("/cancel/" + id, {})).status, 400);
  assert.equal(
    (await admin.post("/admin/table", { id: 6, seats: 6, active: "on" }))
      .status,
    400,
  );
  assert.equal((await owner.post("/cancel/" + id, {})).status, 303);
  assert.match(
    (await other.get("/reserve?guests=8&date=" + visitDate)).html,
    /name="slot" value="11:00"/,
  );
});
test("retrying a booking does not allocate a second available table", async () => {
  const client = await guest();
  const details = booking(2, "18:00");
  const [a, b] = await Promise.all([
    client.post("/reserve", details),
    client.post("/reserve", details),
  ]);
  assert.equal(a.status, 303);
  assert.equal(a.location, b.location);
  assert.equal(
    (
      (await client.get("/account?tab=reservations")).html.match(
        /class="orderTicket"/g,
      ) || []
    ).length,
    1,
  );
});
test("checkout receipt and payment survive a restart and another submit", async () => {
  const client = await guest(),
    sig = await add(client),
    fields = { sig, payment: "test_approved" };
  const id = orderId(await client.post("/checkout", fields));
  await stop();
  await start();
  assert.equal(orderId(await client.post("/checkout", fields)), id);
  assert.match((await client.get("/account")).html, /Paid · simulated payment/);
});

test("editing a profile preserves the contact details on a placed pickup ticket", async () => {
  const client = await guest();
  await client.post("/profile", { name: "Pickup guest", phone: "3065550100" });
  const sig = await add(client);
  const id = orderId(await client.post("/checkout", { sig }));
  await client.post("/profile", { name: "New profile", phone: "3065550199" });
  const result = await admin.get("/admin?tab=orders&id=" + id);
  const record = result.html.split('id="record"')[1].split("</section>")[0];
  assert.match(record, /Pickup guest/);
  assert.match(record, /3065550100/);
  assert.doesNotMatch(record, /New profile|3065550199/);
});

test("staff catalogue changes affect browsing and table capacity affects offered seatings", async () => {
  assert.equal(
    (await admin.post("/admin/category", { name: "Seasonal", active: "on" }))
      .status,
    303,
  );
  const dish = {
    name: "Seasonal special",
    price: "16.75",
    category: "Seasonal",
    description: "Seasonal soup",
    photo: "toast",
    active: "on",
  };
  assert.equal((await admin.post("/admin/dish", dish)).status, 303);
  const client = session();
  assert.match((await client.get("/menu?category=Seasonal")).html, /\$16\.75/);
  assert.equal(
    (await admin.post("/admin/category", { name: "Seasonal" })).status,
    303,
  );
  assert.doesNotMatch(
    (await client.get("/menu?category=Seasonal")).html,
    /<h2>Seasonal special/,
  );
  assert.equal(
    (await admin.post("/admin/table", { id: 6, seats: 7, active: "on" }))
      .status,
    303,
  );
  assert.match(
    (await client.get("/reserve?guests=8&date=" + visitDate)).html,
    /No seatings are available/,
  );
  assert.equal(
    (await admin.post("/admin/table", { id: 6, seats: 8, active: "on" }))
      .status,
    303,
  );
});

test("staff reservation drill-down excludes cancelled records from service totals", async () => {
  const client = await guest();
  const made = await client.post("/reserve", booking(2, "20:00"));
  const id = made.location.match(/booking=(\d+)/)[1];
  assert.equal(
    (await admin.post("/admin/booking", { id, status: "completed" })).status,
    400,
  );
  assert.equal(
    (await admin.post("/admin/booking", { id, status: "cancelled" })).status,
    303,
  );
  const query = "/admin?tab=reservations&date=" + visitDate;
  assert.match(
    (await admin.get(query + "&status=cancelled")).html,
    new RegExp(">#" + id + "</a>"),
  );
  assert.doesNotMatch(
    (await admin.get(query + "&status=non-cancelled")).html,
    new RegExp(">#" + id + "</a>"),
  );
});

test("registration returns field errors, preserves contact details, and requires matching passwords", async () => {
  const client = session();
  await client.get("/register");
  const contact = {
    name: "Zoë O’Neil",
    phone: "+1 (306) 555-0100",
    email: "zoe+pickup@example.test",
  };
  const valid = { ...contact, password, confirmPassword: password };

  const bad = await client.post("/register", {
    name: "123",
    phone: "call me",
    email: "two..dots@-example.test",
    password: "short",
    confirmPassword: "different",
  });
  assert.equal(bad.status, 400);
  for (const name of Object.keys(valid)) {
    assert.match(bad.html, new RegExp('id="' + name + '-error">[^<]+</small>'));
  }
  assert.doesNotMatch(bad.html, /value="(?:short|different)"/);
  assert.equal((await client.get("/account")).status, 303);

  const { confirmPassword, ...missing } = valid;
  const retry = await client.post("/register", missing);
  assert.equal(retry.status, 400);
  assert.match(retry.html, /Enter your password again/);
  assert.match(retry.html, /Zoë O’Neil/);
  assert.doesNotMatch(retry.html, new RegExp(password));
  for (const fields of [
    { phone: "123" },
    { phone: "1234567890123456" },
    { phone: "306---555-0100" },
    { email: "two..dots@example.test" },
    { email: "one@-example.test" },
    { password: "        ", confirmPassword: "        " },
    { confirmPassword: password + "x" },
  ]) {
    assert.equal(
      (await client.post("/register", { ...valid, ...fields })).status,
      400,
    );
  }
  assert.equal((await client.post("/register", valid)).status, 303);
  const other = session();
  await other.get("/register");
  const duplicate = await other.post("/register", {
    ...valid,
    email: valid.email.toUpperCase(),
  });
  assert.equal(duplicate.status, 400);
  assert.match(duplicate.html, /That email is already registered/);
  assert.equal((await other.get("/account")).status, 303);

  const profile = await client.post("/profile", { name: "李明", phone: "bad" });
  assert.equal(profile.status, 400);
  assert.match(profile.html, /id="phone-error">Enter a phone number/);
  assert.match(profile.html, /value="李明"/);
  const saved = await client.get("/account?tab=profile");
  assert.match(saved.html, /Zoë O’Neil/);
  assert.match(saved.html, /306\) 555-0100/);
  assert.equal(
    (await client.post("/profile", { name: "李明", phone: "+81 90-1234-5678" }))
      .status,
    303,
  );
});

test("invalid quantities, notes, dates and filters produce client errors without changing records", async () => {
  const client = await guest();
  const sig = await add(client, 2);
  for (const fields of [{ set: "0", qty: 3 }, { set: 1 }, { qty: "2.5" }]) {
    assert.equal((await client.post("/cart/1", fields)).status, 400);
  }
  for (const fields of [
    { note: "x".repeat(401) },
    { note: "bad\u0000note" },
    { payment: "unknown" },
  ]) {
    assert.equal(
      (await client.post("/checkout", { sig, ...fields })).status,
      400,
    );
  }
  assert.equal(field((await client.get("/cart")).html, "sig"), sig);
  assert.match((await client.get("/account")).html, /No pickup orders yet/);
  for (const url of [
    "/reserve?date=",
    "/reserve?guests=",
    "/reserve?guests=2&guests=3",
    "/reserve?date=2099-02-30",
    "/reserve?slot=25:00",
    "/menu?q=a&q=b",
    "/menu?q=" + "x".repeat(101),
  ]) {
    assert.equal((await client.get(url)).status, 400, url);
  }
  const visit = booking(2, "13:00");
  for (const fields of [
    { date: "2099-02-30" },
    { requestKey: "bad" },
    { guests: 9 },
    { note: "x".repeat(401) },
  ]) {
    assert.equal(
      (await client.post("/reserve", { ...visit, ...fields })).status,
      400,
    );
  }
  assert.match(
    (await client.get("/account?tab=reservations")).html,
    /No reservations yet/,
  );
});

test("the staff editors reject invalid fields before updating the catalogue or dining room", async () => {
  const dish = {
    name: "Validation special",
    price: "19.50",
    photo: "toast",
    category: "Pasta",
    description: "Fresh pasta",
    active: "on",
  };
  for (const fields of [
    { name: " " },
    { description: "x".repeat(2001) },
    { price: "1e2" },
    { price: "10000" },
    { price: "-1" },
    { price: "1.005" },
    { photo: "unknown" },
    { category: "missing" },
    { active: "false" },
  ]) {
    assert.equal(
      (await admin.post("/admin/dish", { ...dish, ...fields })).status,
      400,
    );
  }
  assert.doesNotMatch((await admin.get("/menu")).html, /Validation special/);
  for (const [route, fields] of [
    ["category", { name: "Pasta", active: "false" }],
    ["table", { id: 6, seats: 3, active: "false" }],
    ["table", { seats: 9 }],
    ["booking", { status: "cancelled" }],
    ["order", { from: "placed", status: "confirmed" }],
  ]) {
    assert.equal((await admin.post("/admin/" + route, fields)).status, 400);
  }
  assert.equal(
    (await admin.get("/admin?tab=orders&date=2026-02-30")).status,
    400,
  );
  assert.equal(
    (await admin.get("/admin?tab=orders&status=unknown")).status,
    400,
  );
  assert.equal((await admin.get("/admin?tab=orders&id=abc")).status, 400);
});

test("sign-in keeps a guest's selected quantity and applies the addition once", async () => {
  const client = session();
  await client.get("/dish/1");
  const added = await client.post("/cart/1", { qty: 3 });
  assert.equal(added.status, 303);
  const signIn = await client.get(added.location);
  const next = field(signIn.html, "next");
  assert.match(next, /^\/cart\?add=[a-f0-9]{32}$/);
  const credentials = { email: "legacy@example.test", password, next };
  const rejected = await client.post("/login", {
    ...credentials,
    password: "incorrect password",
  });
  assert.equal(rejected.status, 400);
  assert.equal(field(rejected.html, "next"), next);
  const results = await Promise.all([
    client.post("/login", credentials),
    client.post("/login", credentials),
  ]);
  assert.ok(results.every((res) => res.status === 303));
  assert.ok(results.some((res) => res.location === "/cart"));
  const cart = await client.get("/cart");
  assert.match(cart.html, /id="qty-1"[^>]*value="3"/);
  await client.post("/logout", {});
  const second = await client.post("/cart/1", { qty: 2 });
  const secondNext = field((await client.get(second.location)).html, "next");
  assert.equal(
    (await client.post("/login", { ...credentials, next: secondNext }))
      .location,
    "/cart",
  );
  assert.match((await client.get("/cart")).html, /id="qty-1"[^>]*value="5"/);
});

test("registering from a menu quick-add carries the dish through form errors", async () => {
  const client = session();
  await client.get("/menu");
  const add = await client.post("/cart/2", {});
  const loginPage = await client.get(add.location);
  const registerPath = loginPage.html.match(
    /href="(\/register\?next=[^"]+)"/,
  )[1];
  const next = field((await client.get(registerPath)).html, "next");
  const registration = {
    email: "cart-signup@example.test",
    password,
    confirmPassword: password,
    name: "Cart Guest",
    phone: "3065550172",
    next,
  };
  const rejected = await client.post("/register", {
    ...registration,
    confirmPassword: "mismatch",
  });
  assert.equal(rejected.status, 400);
  assert.equal(field(rejected.html, "next"), next);
  assert.equal(
    (await client.post("/register", registration)).location,
    "/cart",
  );
  assert.match((await client.get("/cart")).html, /id="qty-2"[^>]*value="1"/);
  await client.post("/cart/2", { set: 1, qty: 99 });
  await client.post("/logout", {});
  const over = await client.post("/cart/2", { qty: 1 });
  const returnTo = field((await client.get(over.location)).html, "next");
  const signedIn = await client.post("/login", {
    email: registration.email,
    password,
    next: returnTo,
  });
  const cart = await client.get(signedIn.location);
  assert.match(cart.html, /up to 99 servings/);
  assert.match(cart.html, /id="qty-2"[^>]*value="99"/);
});

test("staff and customer in one browser stay independent across updates and sign-outs", async () => {
  const browser = await guest();
  const reservation = await browser.post("/reserve", booking(2, "15:30"));
  const id = new URL(reservation.location, origin).searchParams.get("booking");
  const history = "/account?tab=reservations";
  const first = await browser.get(history);
  const version = first.html.match(/data-version="([a-f0-9]+)"/)[1];
  const poll = { "X-Oliva-Version": version };
  assert.equal((await browser.get(history, poll)).status, 204);

  assert.match((await browser.get("/admin")).html, /<h1>Staff sign in<\/h1>/);
  const staffLogin = await browser.post("/login", { email, password });
  assert.equal(staffLogin.location, "/admin");
  assert.equal((await browser.get("/admin")).status, 200);
  assert.equal((await browser.get(history, poll)).status, 204);
  assert.equal((await browser.post("/admin/booking", { id, status: "cancelled" })).status, 303);

  const update = await browser.get(history, poll);
  assert.equal(update.status, 200);
  assert.match(update.html, /class="status">cancelled/);
  assert.doesNotMatch(update.html, /Cancel booking/);

  await browser.post("/admin/logout", {});
  assert.equal((await browser.get("/admin")).status, 403);
  assert.equal((await browser.get(history)).status, 200);
  await browser.post("/login", { email, password, next: "/admin" });
  await browser.post("/logout", {});
  assert.equal((await browser.get(history)).status, 303);
  assert.equal((await browser.get("/admin")).status, 200);
});

test("an existing shared staff session moves to the staff workspace", async () => {
  const current = new Map();
  const staff = session(current);
  await staff.get("/login");
  await staff.post("/login", { email, password });
  const previous = new Map([["oliva_sid", current.get("oliva_staff_sid")]]);
  const browser = session(previous);

  assert.equal((await browser.get("/account")).status, 303);
  assert.equal(previous.get("oliva_sid"), "");
  assert.equal(previous.get("oliva_staff_sid"), current.get("oliva_staff_sid"));
  assert.equal((await browser.get("/admin")).status, 200);
  await browser.post("/admin/logout", {});
  assert.equal((await browser.get("/admin")).status, 303);
});

test("a live pickup receipt reports staff changes only to its owner", async () => {
  const owner = await guest();
  const other = await guest();
  const sig = await add(owner);
  const placed = await owner.post("/checkout", { sig, payment: "test_approved" });
  const page = await owner.get(placed.location);
  const poll = { "X-Oliva-Version": page.html.match(/data-version="([a-f0-9]+)"/)[1] };
  assert.equal((await owner.get(placed.location, poll)).status, 204);
  await admin.post("/admin/order", { id: orderId(placed), from: "placed", status: "cancelled" });
  const updated = await owner.get(placed.location, poll);
  assert.equal(updated.status, 200);
  assert.match(updated.html, /Refunded · simulated payment/);
  const unrelated = await other.get(placed.location, poll);
  assert.match(unrelated.html, /No pickup orders yet/);
  assert.doesNotMatch(unrelated.html, /Refunded · simulated payment/);
});
