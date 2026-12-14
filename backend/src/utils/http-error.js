/** An error with an HTTP status. Throw it anywhere; the error handler turns it into a response. */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

module.exports = { HttpError };
