const express = require("express");
const { init } = require("./db");
const {
  orderStages,
  money,
  time,
  paymentLabel,
  seatingTimeLabel,
} = require("./restaurant");
const {
  validateRecordId,
  loadSession,
  requireUser,
  requireAdmin,
  handleError,
} = require("./middleware");
const menu = require("./routes/menu");
const accounts = require("./routes/accounts");
const orders = require("./routes/orders");
const reservations = require("./routes/reservations");
const admin = require("./routes/admin");

const app = express();
app.set("view engine", "ejs");
Object.assign(app.locals, {
  money,
  time,
  paymentLabel,
  orderStages,
  seatingTimeLabel,
});
app.param("id", validateRecordId);
app.use(express.static("public"));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));
app.use("/icons", express.static("node_modules/lucide-static/icons"));
app.use("/fonts/dm", express.static("node_modules/@fontsource/dm-sans/files"));
app.use(
  "/fonts/play",
  express.static("node_modules/@fontsource/playfair-display/files"),
);
app.use(loadSession);

app.get("/", menu.home);
app.get("/menu", menu.menu);
app.get("/dish/:id", menu.dish);
app.get(["/login", "/register"], accounts.accountForm);
app.post(["/login", "/register"], accounts.signInOrRegister);

app.use(requireUser);
app.post("/logout", accounts.logout);
app.get("/account", accounts.account);
app.post("/profile", accounts.saveProfile);
app.get("/cart", orders.cart);
app.post("/cart/:id", orders.updateCart);
app.post("/checkout", orders.checkout);
app.get("/reserve", reservations.findSeatings);
app.post("/reserve", reservations.reserve);
app.post("/cancel/:id", reservations.cancel);

app.use("/admin", requireAdmin);
app.get("/admin", admin.dashboard);
app.post("/admin/:action", admin.update);
app.use(handleError);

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
