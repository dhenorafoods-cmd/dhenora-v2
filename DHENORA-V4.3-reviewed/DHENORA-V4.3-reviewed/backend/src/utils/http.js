function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

function sendDbError(error, context = 'Database operation failed') {
  const e = httpError(500, context);
  e.cause = error;
  return e;
}

module.exports = { asyncRoute, httpError, sendDbError };
