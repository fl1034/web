const { postgresDatabase } = require("./postgres");
const { PGlite } = require("@electric-sql/pglite");
const { Pool } = require("pg");
const fs = require("node:fs");
let db;
if (process.env.DATABASE_URL) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = postgresDatabase(pool);
} else {
  const directory = process.env.DATA_DIR || ".data";
  fs.mkdirSync(directory, { recursive: true });
  db = new PGlite(directory);
}

module.exports = db;
