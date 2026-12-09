const { db, queryRows, queryOne } = require("../db");
const {
  check,
  isIntegerInRange,
  isCalendarDate,
  optionalNote,
} = require("../validation");
const { renderLivePage, timeZone, seatingTimes } = require("../restaurant");
const crypto = require("node:crypto");
const { DateTime } = require("luxon");
function bookingStart(form) {
  const startsAt = DateTime.fromISO(form.date + "T" + form.slot, {
    zone: timeZone,
  });
  check(
    isCalendarDate(form.date) &&
      seatingTimes.includes(form.slot) &&
      startsAt.isValid &&
      startsAt > DateTime.now() &&
      isIntegerInRange(form.guests, 1, 8),
    "Choose a future service time and a party of 1–8.",
  );
  return startsAt.toUTC().toISO();
}
const smallestAvailableTable = `
  select t.* from tables t
  where t.active and t.seats >= $1
    and not exists (
      select 1 from bookings b
      where b.tid = t.id and b.status = 'confirmed'
        and b.start_at < $2::timestamptz + interval '90 minutes'
        and b.start_at + interval '90 minutes' > $2::timestamptz
    )
  order by t.seats, t.id
  limit 1`;

async function findSeatings(req, res) {
  const form = req.query;
  const localNow = DateTime.now().setZone(timeZone);
  const nextServiceDate =
    localNow.toFormat("HH:mm") >= seatingTimes.at(-1)
      ? localNow.plus({ days: 1 })
      : localNow;
  const date = form.date ?? nextServiceDate.toISODate();
  const guests = form.guests ?? 2;
  const midnight = DateTime.fromISO(date, { zone: timeZone });
  check(
    isCalendarDate(date) &&
      midnight.isValid &&
      midnight.toISODate() === date &&
      date >= localNow.toISODate() &&
      isIntegerInRange(guests, 1, 8),
    "Choose a valid date and party size.",
  );
  check(
    form.slot === undefined || seatingTimes.includes(form.slot),
    "Choose a seating from the available times.",
  );
  const possible = seatingTimes
    .map((slot) => DateTime.fromISO(date + "T" + slot, { zone: timeZone }))
    .filter((dt) => dt > DateTime.now());
  const offered = await queryRows(
    `select s.start from unnest($1::timestamptz[]) as s(start)
    where exists (select 1 from tables t where t.active and t.seats >= $2
      and not exists (select 1 from bookings b where b.tid=t.id and b.status='confirmed'
      and b.start_at < s.start + interval '90 minutes' and b.start_at + interval '90 minutes' > s.start))
    order by s.start`,
    [possible.map((dt) => dt.toUTC().toISO()), guests],
  );
  const availableSlots = offered.map((r) =>
    DateTime.fromJSDate(new Date(r.start)).setZone(timeZone).toFormat("HH:mm"),
  );
  const seating = {
    date,
    guests,
    availableSlots,
    selectedSlot: availableSlots.includes(form.slot) ? form.slot : "",
    seatingChanged: Boolean(form.slot && !availableSlots.includes(form.slot)),
    dateLabel: midnight.toFormat("ccc, LLL d"),
    zoneLabel: midnight.offsetNameShort,
  };
  renderLivePage(res, "reserve", { ...seating, requestKey: crypto.randomUUID() }, seating);
}

async function reserve(req, res) {
  const form = req.body;
  const start = bookingStart(form);
  const note = optionalNote(form.note);
  const requestKey = form.requestKey ?? null;
  check(
    requestKey === null ||
      (typeof requestKey === "string" &&
        /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestKey)),
    "Recheck seating availability.",
  );
  const id = await db.transaction(async (transaction) => {
    await transaction.query("lock table bookings in share row exclusive mode");
    if (!requestKey) {
      const previous = await queryOne(
        "select id from bookings where uid=$1 and start_at=$2 and guests=$3 and status='confirmed' and note is not distinct from $4",
        [req.user.id, start, form.guests, note],
        transaction,
      );
      if (previous) return previous.id;
    } else {
      const previous = await queryOne(
        "select id from bookings where uid=$1 and request_key=$2",
        [req.user.id, requestKey],
        transaction,
      );
      if (previous) return previous.id;
    }
    const table = await queryOne(
      smallestAvailableTable,
      [form.guests, start],
      transaction,
    );
    check(table, "That time is fully booked. Please choose another.");
    const inserted = await transaction.query(
      "insert into bookings(uid,tid,start_at,guests,status,note,request_key) values($1,$2,$3,$4,'confirmed',$5,$6) returning id",
      [req.user.id, table.id, start, form.guests, note, requestKey],
    );
    return inserted.rows[0].id;
  });
  res.redirect(303, "/account?booking=" + id + "#booking");
}

async function cancel(req, res) {
  const cancelled = await queryOne(
    `update bookings set status='cancelled'
     where id=$1 and uid=$2 and start_at > now() and status='confirmed'
     returning id`,
    [req.params.id, req.user.id],
  );
  check(cancelled, "This booking cannot be cancelled.");
  res.redirect(303, "/account?tab=reservations");
}

module.exports = { findSeatings, reserve, cancel };
