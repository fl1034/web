const { db, queryRows, queryOne } = require("../db");
const { check, isIntegerInRange, hasText } = require("../validation");
const { timeZone, nextOrderStatuses } = require("../restaurant");
const { menuPhotos } = require("../menu-seed");
const staffDashboard = require("../staff-dashboard");

async function dashboard(req, res) {
  const model = await staffDashboard(queryRows, req.query, timeZone);
  res.render("admin", { ...model, menuPhotos });
}

async function updateOrder({ id, from, status }) {
  check(nextOrderStatuses(from).includes(status), "Invalid status.");
  const updated = await queryOne(
    `update orders set status = $1,
       payment_state = case when $1 = 'cancelled' and payment_state = 'demo_paid'
                            then 'demo_refunded' else payment_state end
     where id = $2 and status = $3 returning id`,
    [status, id, from],
  );
  check(updated, "This order has changed. Refresh the order list.");
}

async function updateBooking({ id, status }) {
  check(
    ["completed", "no_show", "cancelled"].includes(status),
    "Invalid status.",
  );
  const updated = await queryOne(
    `update bookings set status = $1
     where id = $2 and status = 'confirmed'
       and ($1 = 'cancelled' or start_at + interval '90 minutes' <= now())
     returning id`,
    [status, id],
  );
  check(updated, "This change is unavailable.");
}

async function saveCategory({ name, active }) {
  check(hasText(name, 100), "Enter a category name of up to 100 characters.");
  await db.query(
    `insert into categories(name, active) values($1, $2)
     on conflict(name) do update set active = excluded.active`,
    [name.trim(), Boolean(active)],
  );
}

async function saveDish(form) {
  const { name, price, description, category, photo, active, id } = form;
  check(hasText(name, 100), "Enter a dish name of up to 100 characters.");
  check(
    hasText(description, 2000),
    "Enter a dish description of up to 2,000 characters.",
  );
  check(
    typeof price === "string" && /^\d{1,4}(?:\.\d{1,2})?$/.test(price),
    "Enter a price from 0 to 9999.99 with up to two decimal places.",
  );
  check(hasText(category, 100), "Choose a menu category.");
  check(
    typeof photo === "string" && Object.hasOwn(menuPhotos, photo),
    "Choose one of the menu photos.",
  );
  const existingCategory = await queryOne(
    "select name from categories where name=$1",
    [category],
  );
  check(existingCategory, "Choose an existing category.");
  const fields = [
    name.trim(),
    category,
    description.trim(),
    Math.round(Number(price) * 100),
    photo,
    Boolean(active),
  ];
  if (id) {
    const updated = await queryOne(
      `update dishes set name=$1, category=$2, description=$3, price=$4, photo=$5, available=$6
       where id=$7 returning id`,
      [...fields, id],
    );
    check(updated, "Dish unavailable.");
  } else {
    await db.query(
      `insert into dishes(name,category,description,price,photo,available)
       values($1,$2,$3,$4,$5,$6)`,
      fields,
    );
  }
}

async function saveTable({ id, seats, active }) {
  check(isIntegerInRange(seats, 1, 8), "Capacity must be 1–8.");
  const isActive = Boolean(active);
  await db.transaction(async (transaction) => {
    await transaction.query("lock table bookings in share row exclusive mode");
    if (!id) {
      await transaction.query(
        "insert into tables(seats,active) values($1,$2)",
        [seats, isActive],
      );
      return;
    }
    const conflictingBooking = await queryOne(
      `select id from bookings where tid=$1 and status='confirmed'
       and start_at + interval '90 minutes' > now()
       and (guests > $2 or not $3::boolean)`,
      [id, seats, isActive],
      transaction,
    );
    check(!conflictingBooking, "Existing reservations need this table.");
    const updated = await queryOne(
      "update tables set seats=$1,active=$2 where id=$3 returning id",
      [seats, isActive, id],
      transaction,
    );
    check(updated, "Table unavailable.");
  });
}

const actions = {
  order: { save: updateOrder, tab: "orders" },
  booking: { save: updateBooking, tab: "reservations" },
  category: { save: saveCategory, tab: "categories" },
  dish: { save: saveDish, tab: "menu" },
  table: { save: saveTable, tab: "tables" },
};

async function update(req, res) {
  if (["dish", "table", "category"].includes(req.params.action)) {
    check(
      req.body.active === undefined || req.body.active === "on",
      "Choose a valid availability setting.",
    );
  }
  if (req.body.id || ["order", "booking"].includes(req.params.action))
    check(
      isIntegerInRange(req.body.id, 1, 2147483647),
      "Choose a valid record.",
    );
  check(Object.hasOwn(actions, req.params.action), "Unknown action.");
  const { save, tab } = actions[req.params.action];
  await save(req.body);
  res.redirect(303, "/admin?tab=" + tab);
}

module.exports = { dashboard, update };
