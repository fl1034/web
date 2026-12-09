function watchReviewInputs(selector, onChange) {
  const inputs = [...document.querySelectorAll(selector)];
  if (!inputs.length) return;
  const refresh = () =>
    onChange(inputs.some((input) => input.value !== input.defaultValue));
  for (const input of inputs) input.addEventListener("input", refresh);
  window.addEventListener("pageshow", refresh);
  refresh();
}

const checkout = document.querySelector('form[action="/checkout"] button');
if (checkout) {
  const unavailable = checkout.disabled;
  watchReviewInputs('.cartItems input[name="qty"][type="number"]', (dirty) => {
    checkout.disabled = unavailable || dirty;
    document.querySelector("#cart-changes").hidden = !dirty;
  });
}

watchReviewInputs(
  '.bookingSearch input[name="date"], .bookingSearch input[name="guests"]',
  (dirty) => {
    document.querySelector(".times").hidden = dirty;
    const selected = document.querySelector(".selectedTime");
    if (selected) selected.hidden = dirty;
    document.querySelector("#booking-changes").hidden = !dirty;
  },
);
