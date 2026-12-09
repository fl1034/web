const { createHash } = require("node:crypto");
const { DateTime } = require("luxon");

const timeZone = process.env.RESTAURANT_ZONE || "America/Regina";
const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});
const orderStages = ["placed", "confirmed", "preparing", "ready", "completed"];
const seatingTimes = [];
for (let hour = 11; hour <= 20; hour++) {
  seatingTimes.push(hour + ":00", hour + ":30");
}

function nextOrderStatuses(status) {
  const index = orderStages.indexOf(status);
  if (index < 0 || index === orderStages.length - 1) return [];
  const next = [orderStages[index + 1]];
  if (status === "placed" || status === "confirmed") next.push("cancelled");
  return next;
}

function money(cents) {
  return currency.format(cents / 100);
}

function time(timestamp) {
  return DateTime.fromJSDate(new Date(timestamp))
    .setZone(timeZone)
    .toFormat("MMM d, h:mm a");
}

function seatingTimeLabel(slot) {
  return DateTime.fromFormat(slot, "HH:mm").toFormat("h:mm a");
}

function paymentLabel(order) {
  if (order.payment_state === "demo_paid") return "Paid · simulated payment";
  if (order.payment_state === "demo_refunded")
    return "Refunded · simulated payment";
  if (order.status === "cancelled") return "Cancelled · no payment due";
  return "Pay at pickup";
}

function renderPage(res, page, data = {}) {
  return res.render("site", { page, ...data });
}

function renderLivePage(res, page, data, state = data) {
  const { user, count, csrf } = res.locals;
  const liveVersion = createHash("sha256")
    .update(JSON.stringify([page, user?.id, count, csrf, state]))
    .digest("hex");
  if (res.req.method === "GET" && res.req.get("X-Oliva-Version") === liveVersion) {
    return res.status(204).end();
  }
  return renderPage(res, page, { ...data, liveVersion });
}

module.exports = {
  renderLivePage,
  timeZone,
  orderStages,
  seatingTimes,
  nextOrderStatuses,
  money,
  time,
  paymentLabel,
  seatingTimeLabel,
  renderPage,
};
