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
    !/[\u0000-\u001f\u007f]/.test(value) &&
    value.length <= maxLength
  );
}

function searchText(value, maxLength = 100) {
  if (value === undefined || value === "") return "";
  check(
    typeof value === "string" &&
      value.length <= maxLength &&
      !/[\u0000-\u001f\u007f]/.test(value),
    "Use a search or filter of up to " + maxLength + " characters.",
  );
  return value.trim();
}

function isCalendarDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000")
  )
    return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function optionalNote(value) {
  check(
    value == null ||
      (typeof value === "string" &&
        value.length <= 400 &&
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)),
    "Enter a note of up to 400 characters using plain text.",
  );
  return value?.trim() || null;
}

module.exports = {
  check,
  isIntegerInRange,
  hasText,
  searchText,
  isCalendarDate,
  optionalNote,
};
