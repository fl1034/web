function hasUnsavedInput(selector) {
  return [...document.querySelectorAll(selector)].some((input) => input.value !== input.defaultValue);
}

function refreshReview() {
  const checkout = document.querySelector('form[action="/checkout"] button[type="submit"]');
  if (checkout) {
    const dirty = hasUnsavedInput('.cartItems input[type="number"]');
    checkout.disabled = checkout.hasAttribute("data-unavailable") || dirty || !document.querySelector("#cart-price-review").hidden;
    document.querySelector("#cart-changes").hidden = !dirty;
  }
  const times = document.querySelector(".times");
  if (times) {
    const dirty = hasUnsavedInput('.bookingSearch input[name="date"], .bookingSearch input[name="guests"]');
    times.hidden = dirty;
    const selected = document.querySelector(".selectedTime");
    if (selected) selected.hidden = dirty;
    document.querySelector("#booking-changes").hidden = !dirty;
  }
}

document.addEventListener("click", (event) => {
  if (event.target.id === "accept-cart") {
    document.querySelector("#cart-price-review").hidden = true;
    refreshReview();
  }
});
document.addEventListener("input", refreshReview);
document.addEventListener("oliva:updated", refreshReview);
window.addEventListener("pageshow", refreshReview);
refreshReview();
