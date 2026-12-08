function normalizeIndianPhone(input) {
  let value = String(input || '').replace(/\D/g, '');
  if (value.startsWith('91') && value.length === 12) value = value.slice(2);
  if (value.length !== 10 || !/^[6-9]\d{9}$/.test(value)) return null;
  return value;
}

module.exports = { normalizeIndianPhone };
