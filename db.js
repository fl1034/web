const {
  originalDishes,
  additionalDishes,
  trattoriaSpecials,
} = require("./menu-seed");
const { PGlite } = require("@electric-sql/pglite");
const { Pool } = require("pg");
const fs = require("node:fs");
let db;
if (process.env.DATABASE_URL) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = {
    query: (...args) => pool.query(...args),
    transaction: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
} else {
  const directory = process.env.DATA_DIR || ".data";
  fs.mkdirSync(directory, { recursive: true });
  db = new PGlite(directory);
}

async function init() {
  await db.query("SELECT 1");
  const schema = [
    "CREATE TABLE IF NOT EXISTS users(id serial primary key,email text unique,name text,phone text,hash text,admin boolean default false)",
    "CREATE TABLE IF NOT EXISTS sessions(token text primary key,uid int references users,expires timestamptz)",
    "CREATE TABLE IF NOT EXISTS categories(name text primary key, active boolean default true)",
    "CREATE TABLE IF NOT EXISTS dishes(id serial primary key,name text,category text references categories,description text,price int check(price>=0),photo text,available boolean default true)",
    "CREATE TABLE IF NOT EXISTS cart(uid int references users,dish int references dishes,qty int check(qty between 1 and 99),primary key(uid,dish))",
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
  for (const sql of schema) await db.query(sql);
  await db.transaction(async (t) => {
    if ((await t.query("select count(*) from categories")).rows[0].count > 0)
      return;
    for (const c of new Set(originalDishes.map((d) => d[1])))
      await t.query("insert into categories(name) values($1)", [c]);
    for (const d of originalDishes)
      await t.query(
        "insert into dishes(name,category,description,price,photo) values($1,$2,$3,$4,$5)",
        d,
      );
    for (const seats of [2, 2, 4, 4, 6, 8])
      await t.query("insert into tables(seats) values($1)", [seats]);
  });
  const updates = [
    ["expanded-trattoria-menu", additionalDishes],
    ["trattoria-specials", trattoriaSpecials],
  ];
  for (const [name, dishes] of updates) {
    await db.transaction(async (t) => {
      const applied = await t.query(
        "insert into menu_updates(name) values ($1) on conflict do nothing returning name",
        [name],
      );
      if (!applied.rows.length) return;
      for (const category of new Set(dishes.map((d) => d[1]))) {
        await t.query(
          "insert into categories(name) values($1) on conflict do nothing",
          [category],
        );
      }
      for (const dish of dishes) {
        await t.query(
          "insert into dishes(name,category,description,price,photo) select $1,$2,$3,$4,$5 where not exists (select 1 from dishes where lower(name)=lower($1) and category=$2)",
          dish,
        );
      }
    });
  }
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
