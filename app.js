const express = require("express");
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
const { accountFields, accountForms } = require("./public/account-validation");
const orders = require("./routes/orders");
const reservations = require("./routes/reservations");
const admin = require("./routes/admin");

function createApp(configure) {
  const app = express();
  app.set("view engine", "ejs");
  Object.assign(app.locals, {
    accountFields,
    accountForms,
    fieldErrors: {},
    liveVersion: "",
    money,
    time,
    paymentLabel,
    orderStages,
    seatingTimeLabel,
  });
  app.param("id", validateRecordId);
  configure(app);
  app.use(express.urlencoded({ extended: false, limit: "32kb" }));
  app.use(loadSession);

  app.get("/", menu.home);
  app.get("/menu", menu.menu);
  app.get("/dish/:id", menu.dish);
  app.get(["/login", "/register"], accounts.accountForm);
  app.post(["/login", "/register"], accounts.signInOrRegister);

  app.post("/cart/:id", orders.updateCart);
  app.use(requireUser);
  app.post("/logout", accounts.logout);
  app.get("/account", accounts.account);
  app.post("/profile", accounts.saveProfile);
  app.get("/cart", orders.cart);
  app.post("/checkout", orders.checkout);
  app.get("/reserve", reservations.findSeatings);
  app.post("/reserve", reservations.reserve);
  app.post("/cancel/:id", reservations.cancel);

  app.use("/admin", requireAdmin);
  app.get("/admin", admin.dashboard);
  app.post("/admin/logout", accounts.logout);
  app.post("/admin/:action", admin.update);
  app.use(handleError);
  return app;
}

module.exports = { createApp };
