const { db, queryRows, queryOne } = require("../db");
const { check, isIntegerInRange, optionalNote } = require("../validation");
const { renderLivePage } = require("../restaurant");
const crypto = require("node:crypto");
const cartSql = `select d.*, c.qty, k.active, u.cart_revision
   from cart c
   join users u on u.id = c.uid
   join dishes d on d.id = c.dish
   join categories k on k.name = d.category
   where c.uid = $1
   order by d.id`;

function cartSignature(items) {
  const snapshot = items.map((item) => [
    String(item.cart_revision),
    item.id,
    item.name,
    item.qty,
    item.price,
    item.available,
    item.active,
  ]);
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");
}

function cartTotal(items) {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

const cartMessages = {
  unavailable: "Dish unavailable.",
  limit: "A cart can hold up to 99 servings of each dish.",
  review:
    "This saved addition has expired or was already handled. Check your cart before adding the dish again.",
};

async function showCart(
  res,
  userId,
  { declined = false, orderNote = "", cartNotice = "" } = {},
) {
  const cart = await queryRows(cartSql, [userId]);
  renderLivePage(res, "cart", {
    cart,
    cartNotice,
    sig: cartSignature(cart),
    total: cartTotal(cart),
    quantity: cart.reduce((sum, item) => sum + item.qty, 0),
    hasUnavailableItems: cart.some((item) => !item.available || !item.active),
    declined,
    orderNote,
  }, cart);
}

function cart(req, res) {
  const notice = req.query.notice;
  const cartNotice = Object.hasOwn(cartMessages, notice)
    ? cartMessages[notice]
    : "";
  return showCart(res, req.user.id, { cartNotice });
}

async function updateCart(req, res) {
  check(
    req.body.set === undefined || req.body.set === "1",
    "Choose a valid cart update.",
  );
  check(
    req.body.set === undefined || req.body.qty !== undefined,
    "Enter the new quantity.",
  );
  const qty = Number(req.body.qty ?? 1);
  check(
    isIntegerInRange(req.body.qty ?? 1, 0, 99),
    "Choose a quantity from 0 to 99.",
  );
  if (!req.user) {
    if (req.body.set || !qty) {
      return res.redirect(
        303,
        "/login?next=" + encodeURIComponent("/dish/" + req.params.id),
      );
    }
    const token = crypto.randomBytes(16).toString("hex");
    await db.transaction(async (transaction) => {
      await transaction.query(
        "delete from pending_cart_adds where expires <= now()",
      );
      const saved = await queryOne(
        `insert into pending_cart_adds(token,browser_key,dish,qty)
         select $1,$2,d.id,$4 from dishes d join categories k on k.name=d.category
         where d.id=$3 and d.available and k.active returning token`,
        [token, res.locals.csrf, req.params.id, qty],
        transaction,
      );
      check(saved, cartMessages.unavailable);
    });
    return res.redirect(
      303,
      "/login?next=" + encodeURIComponent("/cart?add=" + token),
    );
  }

  await db.transaction(async (transaction) => {
    const problem = await changeCart(
      transaction,
      req.user.id,
      req.params.id,
      qty,
      req.body.set,
    );
    check(!problem, cartMessages[problem]);
  });
  res.redirect(303, "/cart");
}

async function changeCart(transaction, userId, dishId, qty, replace) {
  await transaction.query("select id from users where id=$1 for update", [
    userId,
  ]);
  if (qty === 0) {
    await transaction.query("delete from cart where uid=$1 and dish=$2", [
      userId,
      dishId,
    ]);
  } else {
    const dish = await queryOne(
      "select d.id from dishes d join categories k on k.name=d.category where d.id=$1 and available and active for share",
      [dishId],
      transaction,
    );
    if (!dish) return "unavailable";
    const update = replace
      ? "excluded.qty"
      : "cart.qty+excluded.qty where cart.qty+excluded.qty<=99";
    const updated = await queryOne(
      "insert into cart values($1,$2,$3) on conflict(uid,dish) do update set qty=" +
        update +
        " returning qty",
      [userId, dishId, qty],
      transaction,
    );
    if (!updated) return "limit";
  }
  await transaction.query(
    "update users set cart_revision=cart_revision+1 where id=$1",
    [userId],
  );
}

async function resumeCartAdd(transaction, userId, browserKey, token) {
  const saved = await queryOne(
    `delete from pending_cart_adds where token=$1 and browser_key=$2 and expires>now()
     returning dish,qty`,
    [token, browserKey],
    transaction,
  );
  const problem = saved
    ? await changeCart(transaction, userId, saved.dish, saved.qty, false)
    : "review";
  return problem ? "/cart?notice=" + problem : "/cart";
}

async function checkout(req, res) {
  const payment = req.body.payment ?? "pickup";
  check(
    ["pickup", "test_approved", "test_declined"].includes(payment),
    "Choose a payment option.",
  );
  const orderNote = optionalNote(req.body.note);
  const key = req.body.sig;
  check(
    typeof key === "string" && /^[a-f0-9]{64}$/.test(key),
    "Review your cart before checkout.",
  );
  const id = await db.transaction(async (transaction) => {
    await transaction.query("select id from users where id=$1 for update", [
      req.user.id,
    ]);
    const existing = await queryOne(
      "select id from orders where uid=$1 and checkout_key=$2",
      [req.user.id, key],
      transaction,
    );
    if (existing) return existing.id;
    const cart = await queryRows(
      cartSql + " for share",
      [req.user.id],
      transaction,
    );
    check(
      cart.length &&
        cart.every((dish) => dish.active && dish.available) &&
        key === cartSignature(cart),
      "Your cart has changed. Review it before checkout.",
    );
    if (payment === "test_declined") {
      return null;
    }
    const total = cartTotal(cart);
    check(
      Number.isSafeInteger(total) && total <= 2147483647,
      "This order exceeds the supported total. Reduce the cart quantity.",
    );
    const inserted = await transaction.query(
      `insert into orders(uid, items, total, status, note, checkout_key, payment_state, contact_name, contact_phone)
       select id, $2, $3, 'placed', $4, $5, $6, name, phone
       from users where id=$1
       returning id`,
      [
        req.user.id,
        JSON.stringify(
          cart.map(({ name, price, qty }) => ({ name, price, qty })),
        ),
        total,
        orderNote,
        key,
        payment === "pickup" ? "pickup" : "demo_paid",
      ],
    );
    await transaction.query("delete from cart where uid=$1", [req.user.id]);
    await transaction.query(
      "update users set cart_revision=cart_revision+1 where id=$1",
      [req.user.id],
    );
    return inserted.rows[0].id;
  });
  if (id === null) {
    return showCart(res.status(402), req.user.id, {
      declined: true,
      orderNote,
    });
  }
  res.redirect(303, "/account?order=" + id + "#receipt");
}

module.exports = { cart, updateCart, resumeCartAdd, checkout };
