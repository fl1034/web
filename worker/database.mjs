import { AsyncLocalStorage } from "node:async_hooks";
import { env, waitUntil } from "cloudflare:workers";
import pg from "pg";
import postgres from "../postgres.js";

const requestDatabase = new AsyncLocalStorage();

export function useRequestDatabase(req, res, next) {
  const pool = new pg.Pool({
    connectionString: env.HYPERDRIVE.connectionString,
    max: 2,
  });
  res.once("finish", () => waitUntil(pool.end()));
  req.clientAddress = req.get("CF-Connecting-IP");
  requestDatabase.run(postgres.postgresDatabase(pool), next);
}

export const query = (...args) => requestDatabase.getStore().query(...args);
export const transaction = (fn) => requestDatabase.getStore().transaction(fn);
