const fs = require("node:fs");
const path = require("node:path");
const ejs = require("ejs");
const findGlobals = require("acorn-globals");

const output = ".worker-build";
const assets = path.join(output, "assets");
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
fs.cpSync("public", assets, { recursive: true });

const templates = {};
for (const relative of fs.readdirSync("views", { recursive: true })) {
  if (!relative.endsWith(".ejs")) continue;
  const filename = path.join("views", relative);
  const template = new ejs.Template(fs.readFileSync(filename, "utf8"), {
    filename,
    strict: true,
    compileDebug: false,
  });
  template.compile();
  const globals = findGlobals(
    "function render(escapeFn, include) {" + template.source + "}",
  );
  const locals = globals
    .map((entry) => entry.name)
    .filter((name) => !(name in globalThis));
  const name = relative.split(path.sep).join("/").slice(0, -4);
  templates[name] =
    "function({" +
    locals.join(", ") +
    "}, include) {\n" +
    template.source +
    "\n}";
}
const properties = Object.entries(templates).map(
  ([name, render]) => JSON.stringify(name) + ": " + render,
);
const moduleText =
  "const escapeFn = " +
  ejs.escapeXML.toString() +
  "\nexport default {\n" +
  properties.join(",\n") +
  "\n};\n";
fs.writeFileSync(path.join(output, "views.mjs"), moduleText);

function copyAsset(source, target) {
  const destination = path.join(assets, target);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

for (const [folder, family] of [
  ["dm", "dm-sans"],
  ["play", "playfair-display"],
]) {
  const source = "node_modules/@fontsource/" + family;
  const css = fs.readFileSync("public/style.css", "utf8");
  for (const match of css.matchAll(/\/fonts\/(dm|play)\/([^"')]+)/g)) {
    if (folder === match[1])
      copyAsset(
        path.join(source, "files", match[2]),
        "fonts/" + folder + "/" + match[2],
      );
  }
  copyAsset(path.join(source, "LICENSE"), "fonts/" + folder + "/LICENSE.txt");
}

const sources = [
  "staff-dashboard.js",
  "public/home-gallery.js",
  ...fs
    .readdirSync("views", { recursive: true })
    .filter((name) => name.endsWith(".ejs"))
    .map((name) => path.join("views", name)),
];
const icons = new Set();
for (const filename of sources) {
  const source = fs.readFileSync(filename, "utf8");
  for (const match of source.matchAll(
    /["'](?:\/icons\/)?([a-z][a-z0-9-]*)(?:\.svg)?["']/g,
  )) {
    icons.add(match[1]);
  }
}
for (const name of icons) {
  const filename = "icons/" + name + ".svg";
  const source = path.join("node_modules/lucide-static", filename);
  if (fs.existsSync(source)) copyAsset(source, filename);
}
copyAsset("node_modules/lucide-static/LICENSE", "icons/LICENSE.txt");
