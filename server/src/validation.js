const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function trimmedString(value, maxLength) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
}

function optionalString(value, maxLength) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed.length <= maxLength ? trimmed : null;
}

function normalizedEmail(value) {
  const email = trimmedString(value, 254);
  return email && EMAIL_PATTERN.test(email) ? email.toLowerCase() : null;
}

function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validHttpUrl(value) {
  if (value === null || value === undefined || value === "") return true;
  if (typeof value !== "string" || value.length > 2048) return false;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = {
  isObject,
  normalizedEmail,
  optionalString,
  positiveId,
  trimmedString,
  validDate,
  validHttpUrl,
};
