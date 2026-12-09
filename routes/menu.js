const { queryRows, queryOne } = require("../db");
const { searchText } = require("../validation");
const { renderPage, renderLivePage, seatingTimes, seatingTimeLabel } = require("../restaurant");
const { gallerySlides } = require("../menu-seed");
function home(req, res) {
  if ("category" in req.query || "q" in req.query) {
    const filters = new URLSearchParams();
    for (const key of ["category", "q"]) {
      if (typeof req.query[key] === "string") filters.set(key, req.query[key]);
    }
    return res.redirect(301, "/menu?" + filters.toString());
  }
  renderPage(res, "home", {
    gallerySlides,
    firstSeating: seatingTimeLabel(seatingTimes[0]),
    lastSeating: seatingTimeLabel(seatingTimes.at(-1)),
  });
}

async function menu(req, res) {
  const category = searchText(req.query.category);
  const q = searchText(req.query.q);
  const categories = await queryRows(
    "select name from categories where active order by name",
  );
  const dishes = await queryRows(
    "select d.* from dishes d join categories k on k.name=d.category where k.active and ($1='' or category=$1) and d.name ilike $2 order by d.id",
    [category, "%" + q.replace(/[\\%_]/g, "\\$&") + "%"],
  );
  renderLivePage(res, "menu", { categories, dishes, values: { category, q } });
}

async function dish(req, res) {
  const dish = await queryOne(
    "select d.* from dishes d join categories k on k.name=d.category where d.id=$1 and k.active",
    [req.params.id],
  );
  if (!dish) throw Object.assign(new Error("Dish unavailable."), { public: true, status: 404 });
  renderLivePage(res, "dish", { dish });
}

module.exports = { home, menu, dish };
