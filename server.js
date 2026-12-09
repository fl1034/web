const express = require("express");
const { createApp } = require("./app");
const { init } = require("./db");
const accounts = require("./routes/accounts");

const app = createApp((app) => {
  app.use(express.static("public"));
  app.use("/icons", express.static("node_modules/lucide-static/icons"));
  app.use(
    "/fonts/dm",
    express.static("node_modules/@fontsource/dm-sans/files"),
  );
  app.use(
    "/fonts/play",
    express.static("node_modules/@fontsource/playfair-display/files"),
  );
});

async function start() {
  await init();
  await accounts.seedAdmin();
  const server = app.listen(process.env.PORT || 3000, "0.0.0.0", () => {
    console.log("Oliva listening on port " + server.address().port);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
