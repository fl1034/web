const { DateTime } = require("luxon");
const {
  check,
  isCalendarDate,
  isIntegerInRange,
  searchText,
} = require("./validation");

const { orderStages, nextOrderStatuses } = require("./restaurant");

const sections = {
  overview: ["Overview", "layout-dashboard"],
  orders: ["Orders", "shopping-bag"],
  reservations: ["Reservations", "calendar-days"],
  menu: ["Menu items", "utensils"],
  categories: ["Categories", "tags"],
  tables: ["Dining tables", "armchair"],
};
const orderStates = [...orderStages, "cancelled"];
const bookingStates = ["confirmed", "cancelled", "completed", "no_show"];

function matchesStatus(status, filter) {
  if (!filter) return true;
  if (filter === "active") return !["completed", "cancelled"].includes(status);
  if (filter === "non-cancelled") return status !== "cancelled";
  return status === filter;
}

function availableStatuses(record, isOrder, now) {
  if (!record) return [];
  if (isOrder) return nextOrderStatuses(record.status);
  if (record.status !== "confirmed") return [];

  const seatingEnd = DateTime.fromJSDate(new Date(record.start_at)).plus({
    minutes: 90,
  });
  return now >= seatingEnd
    ? ["cancelled", "completed", "no_show"]
    : ["cancelled"];
}

module.exports = async function staffDashboard(queryRows, query, zone) {
  const now = DateTime.now().setZone(zone);
  const tab = Object.hasOwn(sections, query.tab) ? query.tab : "overview";
  const isOrder = tab === "orders";
  const states = isOrder
    ? ["active", ...orderStates]
    : ["non-cancelled", ...bookingStates];
  check(
    !query.id || isIntegerInRange(query.id, 1, 2147483647),
    "Choose a valid record.",
  );
  check(
    !query.status || states.includes(query.status),
    "Choose a listed status.",
  );
  check(
    !query.date || isCalendarDate(query.date),
    "Choose a valid calendar date.",
  );
  const filters = {
    status: query.status || "",
    date: query.date || "",
    q: searchText(query.q),
  };
  const day = (value) =>
    DateTime.fromJSDate(new Date(value)).setZone(zone).toISODate();
  const [orders, bookings, tables] = await Promise.all([
    queryRows(
      "select o.*,coalesce(o.contact_name,u.name) as name,coalesce(o.contact_phone,u.phone) as phone from orders o join users u on u.id=o.uid order by created desc,id desc",
    ),
    queryRows(
      "select b.*,u.name,u.phone from bookings b join users u on u.id=b.uid order by start_at,id",
    ),
    queryRows("select * from tables order by id"),
  ]);
  const today = now.toISODate();
  const todaysOrders = orders.filter((o) => day(o.created) === today);
  const todaysBookings = bookings.filter(
    (b) => day(b.start_at) === today && b.status !== "cancelled",
  );
  const activeOrders = orders.filter(
    (o) => !["completed", "cancelled"].includes(o.status),
  );
  const currentTables = new Set(
    bookings
      .filter((b) => {
        const start = new Date(b.start_at).valueOf();
        return (
          b.status === "confirmed" &&
          start <= now.toMillis() &&
          now.toMillis() < start + 90 * 60000
        );
      })
      .map((b) => b.tid),
  );
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = now.minus({ days: 6 - i });
    return { date: date.toISODate(), label: date.toFormat("ccc"), count: 0 };
  });
  const days = new Map(week.map((d) => [d.date, d]));
  for (const order of orders) {
    const bucket = days.get(day(order.created));
    if (bucket) bucket.count++;
  }
  const records = isOrder ? orders : bookings;
  const list = records.filter((record) => {
    if (!matchesStatus(record.status, filters.status)) return false;
    const recordDate = isOrder ? record.created : record.start_at;
    if (filters.date && day(recordDate) !== filters.date) return false;
    const searchText = (record.name + " #" + record.id).toLowerCase();
    return searchText.includes(filters.q.toLowerCase());
  });
  const selected = records.find((record) => String(record.id) === query.id);
  return {
    tab,
    sections,
    zone,
    dateLabel: now.toFormat("cccc, LLLL d"),
    filters,
    states,
    list,
    selected,
    statusOptions: availableStatuses(selected, isOrder, now),
    activeOrders,
    todaysOrders,
    todaysBookings,
    currentTables,
    tables,
    week,
    upcoming: bookings
      .filter(
        (b) =>
          b.status === "confirmed" && new Date(b.start_at) >= now.toJSDate(),
      )
      .slice(0, 4),
    dishes:
      tab === "menu" ? await queryRows("select * from dishes order by id") : [],
    categories: ["menu", "categories"].includes(tab)
      ? await queryRows("select * from categories order by name")
      : [],
  };
};
