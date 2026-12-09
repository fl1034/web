function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { public: true });
}

function isIntegerInRange(value, min, max) {
  if (typeof value !== "number" && typeof value !== "string") return false;
  const number = Number(value);
  return (
    /^(0|[1-9]\d*)$/.test(String(value)) &&
    Number.isSafeInteger(number) &&
    number >= min &&
    number <= max
  );
}

function hasText(value, maxLength) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= maxLength
  );
}

function optionalNote(value) {
  check(
    value == null || (typeof value === "string" && value.length <= 400),
    "Keep your note under 401 characters.",
  );
  return value?.trim() || null;
}

module.exports = { check, isIntegerInRange, hasText, optionalNote };
