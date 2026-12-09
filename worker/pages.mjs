import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const log = await fs.readFile(process.env.WRANGLER_OUTPUT_FILE_PATH, "utf8");
const deployed = log
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line))
  .findLast((entry) => entry.type === "deploy");
const origin = deployed?.targets?.find((target) =>
  /^https:\/\/oliva-trattoria\.[a-z0-9-]+\.workers\.dev$/.test(target),
);
if (!origin)
  throw new Error("Wrangler did not return a public URL for oliva-trattoria.");

async function verify(route, expected) {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const response = await fetch(origin + route, {
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok && (await response.text()).includes(expected)) return;
    } catch (error) {
      if (attempt === 11) throw error;
    }
    if (attempt < 11) await delay(5000);
  }
  throw new Error(
    "The deployed restaurant did not pass its check for " + route,
  );
}
await Promise.all([
  verify("/", "welcome-title"),
  verify("/menu", 'id="menu-title"'),
  verify("/reserve", "Find a seating"),
  verify("/login", "Welcome back"),
]);

const base = "/" + process.env.GITHUB_REPOSITORY.split("/")[1] + "/";
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Oliva Trattoria</title>
<script>
  const target = new URL(${JSON.stringify(origin)});
  const base = ${JSON.stringify(base)};
  if (location.pathname.startsWith(base)) target.pathname = location.pathname.slice(base.length);
  target.search = location.search;
  target.hash = location.hash;
  location.replace(target.href);
</script>
<meta http-equiv="refresh" content="0;url=${origin}/">
</head><body><a href="${origin}/">Visit Oliva Trattoria</a></body></html>`;
const output = path.join(".worker-build", "pages");
await fs.mkdir(output, { recursive: true });
await Promise.all(
  ["index.html", "404.html"].map((file) =>
    fs.writeFile(path.join(output, file), html),
  ),
);
console.log("Verified " + origin + " and prepared GitHub Pages.");
