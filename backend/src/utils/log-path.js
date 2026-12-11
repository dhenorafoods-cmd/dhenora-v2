// The Shadowfax callback keeps its secret in the URL path, so the path must never be logged as-is.
function redactPath(path) {
  return String(path || '').replace(/^(\/api\/shipping\/webhook\/).+$/i, '$1[redacted]');
}
module.exports = { redactPath };
