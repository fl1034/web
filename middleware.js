const crypto = require("node:crypto");
const { DateTime } = require("luxon");
const { queryOne } = require("./db");
const { check, isIntegerInRange } = require("./validation");
const { timeZone, renderPage } = require("./restaurant");

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
};

function pendingCartAddToken(path) {
  return typeof path === "string"
    ? /^\/cart\?add=([0-9a-f]{32})$/.exec(path)?.[1]
    : undefined;
}

const safeDestination = (path) =>
  typeof path === "string" &&
  (pendingCartAddToken(path) ||
    /^\/(admin|cart|menu|reserve|account|dish\/\d+|reserve\?date=\d{4}-\d{2}-\d{2}&guests=[1-8]&slot=\d{2}%3A\d{2})$/.test(
      path,
    ))
    ? path
    : "/";

const customerCookie = "oliva_sid";
const staffCookie = "oliva_staff_sid";
const staffCookieOptions = { ...cookieOptions, path: "/admin" };

async function loadSession(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  const cookies = Object.fromEntries(
    (req.headers.cookie || "").split(";").map((s) => s.trim().split("=")),
  );
  const csrf = cookies.oliva_csrf || crypto.randomUUID();
  if (!cookies.oliva_csrf) res.cookie("oliva_csrf", csrf, cookieOptions);
  check(
    req.method !== "POST" || (cookies.oliva_csrf && req.body?.csrf === csrf),
    "Please reload the page and try again.",
  );
  const fields = req.method === "POST" ? req.body : req.query;
  check(
    Object.values(fields || {}).every((value) => typeof value === "string"),
    "Send each form field only once.",
  );
  const staffRoute = /^\/admin(?:\/|$)/i.test(req.path);
  const cookie =
    staffRoute && cookies[staffCookie] ? staffCookie : customerCookie;
  req.sessionToken = cookies[cookie];
  let user = req.sessionToken && await queryOne(
    "select u.id,u.name,u.email,u.phone,u.admin,s.expires from sessions s join users u on u.id=s.uid where token=$1 and expires>now()",
    [req.sessionToken],
  );
  if (user?.admin && cookie === customerCookie) {
    res.cookie(staffCookie, req.sessionToken, {
      ...staffCookieOptions,
      expires: new Date(user.expires),
    });
    res.clearCookie(customerCookie, cookieOptions);
    if (!staffRoute) user = null;
  }
  const cartCount = user
    ? await queryOne(
        "select coalesce(sum(qty),0) as total from cart where uid=$1",
        [user.id],
      )
    : null;
  Object.assign(res.locals, {
    csrf,
    user,
    count: Number(cartCount?.total ?? 0),
    page: "",
    values: req.query,
    msg: "",
    today: DateTime.now().setZone(timeZone).toISODate(),
  });
  req.user = user;
  next();
}

function validateRecordId(req, res, next, id) {
  check(isIntegerInRange(id, 1, 2147483647), "Choose a valid record.");
  next();
}

function requireUser(req, res, next) {
  if (req.user || (req.method === "GET" && req.path === "/reserve"))
    return next();
  const returnTo = /^\/cart\/\d+$/.test(req.path)
    ? req.path.replace("/cart/", "/dish/")
    : safeDestination(req.path);
  res.redirect(303, "/login?next=" + encodeURIComponent(returnTo));
}

function requireAdmin(req, res, next) {
  if (!req.user.admin) {
    if (req.method === "GET" && req.path === "/") {
      return renderPage(res.status(403), "login", { values: { next: "/admin" } });
    }
    throw Object.assign(new Error("Administrator access required."), {
      public: true,
      status: 403,
    });
  }
  next();
}

function errorReturnPath(req) {
  const path = req.path;
  if (path.startsWith("/admin")) return req.user?.admin ? "/admin" : "/login?next=/admin";
  if (path.startsWith("/reserve")) return "/reserve";
  if (path === "/checkout" || path.startsWith("/cart")) return "/cart";
  if (path.startsWith("/cancel") || path === "/profile") return "/account";
  if (path.startsWith("/dish/") || path === "/menu") return "/menu";
  return "/";
}

function handleError(err, req, res, next) {
  if (
    err.public &&
    req.method === "POST" &&
    ["/login", "/register"].includes(req.path) &&
    res.locals.csrf
  ) {
    return renderPage(res.status(400), req.path.slice(1), {
      msg: err.message,
      values: {
        email: req.body.email,
        name: req.body.name,
        phone: req.body.phone,
        next: safeDestination(req.body.next),
      },
    });
  }
  if (
    [
      "entity.too.large",
      "parameters.too.many",
      "entity.parse.failed",
      "encoding.unsupported",
      "charset.unsupported",
    ].includes(err.type)
  ) {
    return res
      .status(err.status)
      .render("error", {
        back: errorReturnPath(req),
        message: "The form could not be read. Check its size and try again.",
      });
  }
  if (!err.public) console.error(err.message);
  res.status(err.public ? err.status || 400 : 500).render("error", {
    back: errorReturnPath(req),
    message: err.public ? err.message : "The request could not be completed.",
  });
}

module.exports = {
  cookieOptions,
  customerCookie,
  staffCookie,
  staffCookieOptions,
  safeDestination,
  pendingCartAddToken,
  loadSession,
  validateRecordId,
  requireUser,
  requireAdmin,
  handleError,
};
