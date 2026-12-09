const { db, queryRows, queryOne } = require("../db");
const { check } = require("../validation");
const { validateAccount } = require("../public/account-validation");
const { renderPage } = require("../restaurant");
const { cookieOptions, safeDestination } = require("../middleware");
const crypto = require("node:crypto");
const argon = require("#oliva-passwords");

const attempts = new Map();

function authPage(req) {
  return req.path.toLowerCase().replace(/\/$/, "") === "/register"
    ? "register"
    : "login";
}

function accountForm(req, res) {
  renderPage(res, authPage(req), {
    values: { next: safeDestination(req.query.next) },
  });
}

function limitSignInAttempts(ip) {
  const attempt = attempts.get(ip) || { count: 0, until: 0 };
  if (attempt.until < Date.now()) {
    attempt.count = 0;
    attempt.until = Date.now() + 10 * 60 * 1000;
  }
  attempt.count++;
  attempts.set(ip, attempt);
  check(attempt.count <= 40, "Too many attempts. Try again later.");
}

async function signInOrRegister(req, res) {
  const form = req.body;
  const page = authPage(req);
  limitSignInAttempts(req.clientAddress || req.ip);
  const values = {
    name: form.name,
    phone: form.phone,
    email: form.email,
    next: safeDestination(form.next),
  };
  const invalid = (fieldErrors) =>
    renderPage(res.status(400), page, { values, fieldErrors });
  const errors = validateAccount(page, form);
  if (Object.keys(errors).length) return invalid(errors);

  const email = form.email.trim().toLowerCase();
  let user = await queryOne("select * from users where email=$1", [email]);
  if (page === "register") {
    const duplicate = {
      email: "That email is already registered. Sign in to use that account.",
    };
    if (user) return invalid(duplicate);
    user = await queryOne(
      "insert into users(email,name,phone,hash) values($1,$2,$3,$4) on conflict(email) do nothing returning id",
      [
        email,
        form.name.trim(),
        form.phone.trim(),
        await argon.hash(form.password),
      ],
    );
    if (!user) return invalid(duplicate);
  } else {
    check(
      user && (await argon.verify(user.hash, form.password)),
      "Email or password is incorrect.",
    );
  }
  const sid = crypto.randomUUID();
  await db.query("insert into sessions values($1,$2,now()+interval '7 days')", [
    sid,
    user.id,
  ]);
  res.cookie("oliva_sid", sid, { ...cookieOptions, maxAge: 604800000 });
  res.redirect(303, safeDestination(form.next));
}

async function logout(req, res) {
  await db.query("delete from sessions where token=$1", [
    (req.headers.cookie || "").match(/oliva_sid=([^;]+)/)?.[1],
  ]);
  res.clearCookie("oliva_sid");
  res.redirect(303, "/");
}

async function saveProfile(req, res) {
  const contactValues = { name: req.body.name, phone: req.body.phone };
  const fieldErrors = validateAccount("profile", contactValues);
  if (Object.keys(fieldErrors).length) {
    return renderPage(res.status(400), "account", {
      tab: "profile",
      contactValues,
      fieldErrors,
    });
  }
  await db.query("update users set name=$1,phone=$2 where id=$3", [
    contactValues.name.trim(),
    contactValues.phone.trim(),
    req.user.id,
  ]);
  res.redirect(303, "/account?profile=saved#profile");
}

async function account(req, res) {
  const { booking, profile, tab } = req.query;
  let activeTab = ["reservations", "profile"].includes(tab) ? tab : "orders";
  if (booking) activeTab = "reservations";
  else if (profile) activeTab = "profile";

  renderPage(res, "account", {
    tab: activeTab,
    contactValues: req.user,
    orders: await queryRows(
      "select * from orders where uid=$1 order by id desc",
      [req.user.id],
    ),
    bookings: await queryRows(
      "select * from bookings where uid=$1 order by start_at desc",
      [req.user.id],
    ),
  });
}

async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  check(ADMIN_PASSWORD.length >= 12, "Use a longer admin password.");
  const email = ADMIN_EMAIL.trim().toLowerCase();
  if (await queryOne("select id from users where email=$1", [email])) return;
  await db.query(
    `insert into users(email,name,phone,hash,admin) values($1,'Restaurant admin','',$2,true)
     on conflict(email) do nothing`,
    [email, await argon.hash(ADMIN_PASSWORD)],
  );
}

module.exports = {
  seedAdmin,
  accountForm,
  signInOrRegister,
  logout,
  saveProfile,
  account,
};
