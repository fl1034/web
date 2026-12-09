"use strict";

const accountFields = {
  name: { label: "Full name", type: "text", autocomplete: "name", max: 100 },
  phone: { label: "Phone number", type: "tel", autocomplete: "tel", max: 30 },
  email: {
    label: "Email address",
    type: "email",
    autocomplete: "email",
    max: 254,
  },
  password: { label: "Password", type: "password", max: 256 },
  confirmPassword: {
    label: "Confirm password",
    type: "password",
    autocomplete: "new-password",
    max: 256,
  },
};

const accountForms = {
  register: ["name", "phone", "email", "password", "confirmPassword"],
  login: ["email", "password"],
  profile: ["name", "phone"],
};

function isRegistrationEmail(value) {
  const parts = value.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  const atom = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/;
  const label = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
  return (
    local.length <= 64 &&
    local.split(".").every((part) => atom.test(part)) &&
    domain.includes(".") &&
    domain.split(".").every((part) => label.test(part))
  );
}

function isPhoneNumber(value) {
  const digits = value.replace(/[^0-9]/g, "");
  const groups = value.replace(/\(([0-9]+)\)/g, "$1");
  return (
    digits.length >= 7 &&
    digits.length <= 15 &&
    /^\+?[0-9]+(?:[ .-][0-9]+)*$/.test(groups)
  );
}

function validateAccount(mode, values) {
  const errors = {};
  for (const field of accountForms[mode]) {
    const raw = values[field];
    const value = typeof raw === "string" ? raw : "";
    const trimmed = value.trim();
    if (!value || (!trimmed && !(mode === "login" && field === "password"))) {
      errors[field] =
        field === "confirmPassword"
          ? "Enter your password again."
          : "Enter your " + accountFields[field].label.toLowerCase() + ".";
    } else if (value.length > accountFields[field].max) {
      errors[field] =
        "Use at most " + accountFields[field].max + " characters.";
    } else if (
      field === "name" &&
      (!/\p{L}/u.test(trimmed) ||
        !/^[\p{L}\p{M}\p{Zs}\p{Pd}'’ʻʼ.·\u200c\u200d]+$/u.test(trimmed))
    ) {
      errors.name = "Use the letters and punctuation in your name.";
    } else if (field === "phone" && !isPhoneNumber(trimmed)) {
      errors.phone =
        "Enter a phone number with 7–15 digits, such as (306) 555-0123.";
    } else if (
      field === "email" &&
      !(mode === "login"
        ? /^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(
            trimmed,
          )
        : isRegistrationEmail(trimmed))
    ) {
      errors.email = "Enter an email address such as name@example.com.";
    } else if (
      field === "password" &&
      mode === "register" &&
      value.length < 8
    ) {
      errors.password = "Use at least 8 characters.";
    } else if (field === "confirmPassword" && value !== values.password) {
      errors.confirmPassword = "The passwords must match.";
    }
  }
  return errors;
}

function enableAccountValidation(form) {
  const mode = form.dataset.accountForm;
  const fields = accountForms[mode];
  const touched = new Set(
    fields.filter(
      (name) => form.elements[name].getAttribute("aria-invalid") === "true",
    ),
  );
  const serverErrors = new Map(
    [...touched].map((name) => [
      name,
      form.querySelector("#" + name + "-error").textContent,
    ]),
  );
  function refresh() {
    const errors = validateAccount(
      mode,
      Object.fromEntries(new FormData(form)),
    );
    for (const name of touched) {
      const input = form.elements[name];
      const message =
        errors[name] || input.validationMessage || serverErrors.get(name) || "";
      input.setAttribute("aria-invalid", String(Boolean(message)));
      form.querySelector("#" + name + "-error").textContent = message;
    }
    return fields.find(
      (name) => form.elements[name].getAttribute("aria-invalid") === "true",
    );
  }
  form.addEventListener("focusout", (event) => {
    if (fields.includes(event.target.name)) {
      touched.add(event.target.name);
      refresh();
    }
  });
  form.addEventListener("input", (event) => {
    serverErrors.delete(event.target.name);
    if (event.target.name === "password")
      serverErrors.delete("confirmPassword");
    refresh();
  });
  form.addEventListener("submit", (event) => {
    fields.forEach((name) => touched.add(name));
    const firstInvalid = refresh();
    if (firstInvalid) {
      event.preventDefault();
      form.elements[firstInvalid].focus();
    }
  });
  form.noValidate = true;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { accountFields, accountForms, validateAccount };
} else {
  document
    .querySelectorAll("form[data-account-form]")
    .forEach(enableAccountValidation);
}
