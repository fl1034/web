const { db, queryRows, queryOne } = require("../db");
const { check } = require("../validation");
const { validateAccount } = require("../public/account-validation");
const { renderPage, renderLivePage } = require("../restaurant");
const { resumeCartAdd } = require("./orders");
const {
  cookieOptions,
  customerCookie,
  staffCookie,
  staffCookieOptions,
  safeDestination,
  pendingCartAddToken,
} = require("../middleware");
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
  const existingUser = await queryOne("select * from users where email=$1", [
    email,
  ]);
  const duplicateEmail = {
    email: "That email is already registered. Sign in to use that account.",
  };
  let newPasswordHash;
  if (page === "register") {
    if (existingUser) return invalid(duplicateEmail);
    newPasswordHash = await argon.hash(form.password);
  } else {
    check(
      existingUser && (await argon.verify(existingUser.hash, form.password)),
      "Email or password is incorrect.",
    );
  }
  const staff = page === "login" && existingUser.admin;
  if (values.next === "/admin" && !staff) {
    return invalid({ email: "Use a staff account to open the staff dashboard." });
  }
  const sid = crypto.randomUUID();
  const destination = await db.transaction(async (transaction) => {
    let user = existingUser;
    if (page === "register") {
      user = await queryOne(
        "insert into users(email,name,phone,hash) values($1,$2,$3,$4) on conflict(email) do nothing returning id",
        [email, form.name.trim(), form.phone.trim(), newPasswordHash],
        transaction,
      );
      if (!user) return null;
    }
    const token = !staff && pendingCartAddToken(values.next);
    const next = token
      ? await resumeCartAdd(transaction, user.id, res.locals.csrf, token)
      : values.next;
    await transaction.query(
      "insert into sessions values($1,$2,now()+interval '7 days')",
      [sid, user.id],
    );
    return next;
  });
  if (!destination) return invalid(duplicateEmail);
  res.cookie(staff ? staffCookie : customerCookie, sid, {
    ...(staff ? staffCookieOptions : cookieOptions),
    maxAge: 604800000,
  });
  res.redirect(303, staff ? "/admin" : destination);
}

async function logout(req, res) {
  await db.query("delete from sessions where token=$1", [req.sessionToken]);
  const staff = req.user.admin;
  res.clearCookie(
    staff ? staffCookie : customerCookie,
    staff ? staffCookieOptions : cookieOptions,
  );
  res.redirect(303, staff ? "/login?next=/admin" : "/");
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

  const data = { tab: activeTab, contactValues: req.user };
  if (activeTab === "profile") return renderPage(res, "account", data);
  if (activeTab === "reservations") {
    data.bookings = await queryRows(
      "select *, (status='confirmed' and start_at>now()) as cancellable from bookings where uid=$1 order by start_at desc,id desc",
      [req.user.id],
    );
  } else {
    data.orders = await queryRows(
      "select * from orders where uid=$1 order by id desc",
      [req.user.id],
    );
  }
  renderLivePage(res, "account", data);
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
