(() => {
  const { livePage, viewer } = document.body.dataset;
  const url = livePage === "cart" ? "/cart" : location.pathname + location.search;
  const interval = 5000;
  let version = document.body.dataset.version;
  let timer;
  let pending = false;
  let delay = interval;

  function updateRegion(current, incoming) {
    const active = document.activeElement;
    const drafts = new Map();
    for (const field of current.querySelectorAll("input[id], select[id], textarea[id]")) {
      if (field.type === "number" && field.value === field.defaultValue) continue;
      drafts.set(field.id, field.value);
    }
    current.replaceChildren(...incoming.childNodes);
    for (const field of current.querySelectorAll("input[id], select[id], textarea[id]")) {
      if (drafts.has(field.id)) field.value = drafts.get(field.id);
    }
    if (active.id && !active.isConnected) {
      const replacement = document.getElementById(active.id);
      replacement?.focus({ preventScroll: true });
      if (replacement instanceof HTMLTextAreaElement) {
        replacement.setSelectionRange(active.selectionStart, active.selectionEnd);
      }
    }
  }

  function applyUpdate(next) {
    const regions = document.querySelectorAll("[data-live-region]");
    const oldSignature = document.querySelector('input[name="sig"]')?.value;
    const reviewWasOpen = document.querySelector("#cart-price-review")?.hidden === false;
    for (const current of regions) {
      const incoming = next.querySelector('[data-live-region="' + current.dataset.liveRegion + '"]');
      if (incoming) updateRegion(current, incoming);
    }
    const review = document.querySelector("#cart-price-review");
    if (review && (reviewWasOpen || oldSignature !== document.querySelector('input[name="sig"]').value)) {
      review.hidden = false;
    }
    const count = document.querySelector(".cartlink b");
    if (count) count.textContent = next.querySelector(".cartlink b").textContent;
    const date = document.querySelector('.bookingSearch input[name="date"]');
    if (date) {
      const incoming = next.querySelector('.bookingSearch input[name="date"]');
      const edited = date.value !== date.defaultValue;
      date.min = incoming.min;
      date.defaultValue = incoming.defaultValue;
      if (!edited) date.value = incoming.value;
    }
    document.dispatchEvent(new Event("oliva:updated"));
  }

  async function refresh() {
    clearTimeout(timer);
    if (document.hidden || pending) return;
    pending = true;
    try {
      const response = await fetch(url, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "X-Oliva-Version": version },
        signal: AbortSignal.timeout(12000),
      });
      if (response.redirected || (livePage === "dish" && response.status === 404)) {
        location.replace(response.redirected ? response.url : "/menu");
        return;
      }
      if (!response.ok) throw new Error("Update unavailable");
      delay = interval;
      if (response.status === 204) return;
      const next = new DOMParser().parseFromString(await response.text(), "text/html");
      if (next.body.dataset.viewer !== viewer || next.body.dataset.livePage !== livePage) {
        location.replace(url);
        return;
      }
      applyUpdate(next);
      version = next.body.dataset.version;
    } catch {
      delay = Math.min(delay * 2, 60000);
    } finally {
      pending = false;
      if (!document.hidden) timer = setTimeout(refresh, delay);
    }
  }

  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh();
  });
  if (!document.hidden) timer = setTimeout(refresh, interval);
})();
