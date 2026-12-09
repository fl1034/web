import { httpServerHandler } from "cloudflare:node";
import path from "node:path";
import application from "../app.js";
import database from "../db.js";
import accounts from "../routes/accounts.js";
import templates from "../.worker-build/views.mjs";
import { useRequestDatabase } from "./database.mjs";
export { PasswordHasher } from "./password-hasher.mjs";

function render(name, locals) {
  if (!Object.hasOwn(templates, name)) throw new Error("Unknown view: " + name);
  return templates[name](locals, (partial, data) =>
    render(path.posix.join(path.posix.dirname(name), partial), {
      ...locals,
      ...data,
    }),
  );
}

let initialized = false;
const app = application.createApp((app) => {
  app.render = (view, options, callback) => {
    try {
      callback(
        null,
        render(view, { ...app.locals, ...options._locals, ...options }),
      );
    } catch (error) {
      callback(error);
    }
  };
  app.use(useRequestDatabase);
  app.use(async (req, res, next) => {
    if (!initialized) {
      await database.init();
      await accounts.seedAdmin();
      initialized = true;
    }
    next();
  });
});

app.listen(3000);
export default httpServerHandler({ port: 3000 });
