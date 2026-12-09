const {
  originalDishes,
  additionalDishes,
  trattoriaSpecials,
} = require("./menu-seed");
const db = require("#oliva-database");

async function createSchema(transaction) {
  const schema = [
    "CREATE TABLE IF NOT EXISTS users(id serial primary key,email text unique,name text,phone text,hash text,admin boolean default false)",
    "CREATE TABLE IF NOT EXISTS sessions(token text primary key,uid int references users,expires timestamptz)",
    "CREATE TABLE IF NOT EXISTS categories(name text primary key, active boolean default true)",
    "CREATE TABLE IF NOT EXISTS dishes(id serial primary key,name text,category text references categories,description text,price int check(price>=0),photo text,available boolean default true)",
    "CREATE TABLE IF NOT EXISTS cart(uid int references users,dish int references dishes,qty int check(qty between 1 and 99),primary key(uid,dish))",
    `create table if not exists pending_cart_adds(
       token text primary key, browser_key text not null, dish int not null references dishes,
       qty int not null check(qty between 1 and 99), expires timestamptz not null default now()+interval '1 hour')`,
    "create index if not exists pending_cart_adds_expires on pending_cart_adds(expires)",
    "CREATE TABLE IF NOT EXISTS orders(id serial primary key,uid int references users,items jsonb,total int,status text,created timestamptz default now())",
    "CREATE TABLE IF NOT EXISTS tables(id serial primary key,seats int,active boolean default true)",
    "CREATE TABLE IF NOT EXISTS bookings(id serial primary key,uid int references users,tid int references tables,start_at timestamptz,guests int,status text)",
  ];
  schema.push(
    "create table if not exists menu_updates (name text primary key)",
    "alter table users add column if not exists cart_revision bigint not null default 0",
    "alter table orders add column if not exists checkout_key text",
    "alter table orders add column if not exists contact_name text",
    "alter table orders add column if not exists contact_phone text",
    "create unique index if not exists orders_checkout_key on orders(uid, checkout_key)",
    "alter table orders add column if not exists payment_state text not null default 'pickup' check(payment_state in ('pickup','demo_paid','demo_refunded'))",
    "alter table bookings add column if not exists request_key uuid",
    "create unique index if not exists bookings_request_key on bookings(uid, request_key)",
    "alter table orders add column if not exists note text",
    "alter table bookings add column if not exists note text",
  );
  const sql = schema.join(";\n");
  if (transaction.exec) await transaction.exec(sql);
  else await transaction.query(sql);
}

async function addDishes(transaction, dishes) {
  const categories = [...new Set(dishes.map((dish) => dish[1]))];
  await transaction.query(
    "insert into categories(name) select unnest($1::text[]) on conflict do nothing",
    [categories],
  );
  await transaction.query(
    `insert into dishes(name, category, description, price, photo)
     select item->>0, item->>1, item->>2, (item->>3)::int, item->>4
     from jsonb_array_elements($1::jsonb) with ordinality as menu(item, position)
     where not exists (select 1 from dishes where lower(name)=lower(item->>0) and category=item->>1)
     order by position`,
    [JSON.stringify(dishes)],
  );
}

async function seedRestaurant(transaction) {
  const existing = await transaction.query("select 1 from categories limit 1");
  if (existing.rows.length) return;
  await addDishes(transaction, originalDishes);
  await transaction.query(
    "insert into tables(seats) values(2),(2),(4),(4),(6),(8)",
  );
}

async function updateMenu(transaction) {
  const updates = [
    ["expanded-trattoria-menu", additionalDishes],
    ["trattoria-specials", trattoriaSpecials],
  ];
  for (const [name, dishes] of updates) {
    const applied = await transaction.query(
      "insert into menu_updates(name) values ($1) on conflict do nothing returning name",
      [name],
    );
    if (applied.rows.length) await addDishes(transaction, dishes);
  }
}

const schemaVersion = "oliva-schema-v2";

async function init() {
  try {
    const existing = await queryOne(
      "select name from menu_updates where name=$1",
      [schemaVersion],
    );
    if (existing) return;
  } catch (error) {
    if (error.code !== "42P01") throw error;
  }
  await db.transaction(async (transaction) => {
    await transaction.query("select pg_advisory_xact_lock(12881642)");
    await createSchema(transaction);
    const applied = await queryOne(
      "insert into menu_updates(name) values($1) on conflict do nothing returning name",
      [schemaVersion],
      transaction,
    );
    if (!applied) return;
    await seedRestaurant(transaction);
    await updateMenu(transaction);
  });
}

async function queryRows(sql, values = [], connection = db) {
  const result = await connection.query(sql, values);
  return result.rows;
}

async function queryOne(sql, values = [], connection = db) {
  const rows = await queryRows(sql, values, connection);
  return rows[0];
}

module.exports = { db, init, queryRows, queryOne };
