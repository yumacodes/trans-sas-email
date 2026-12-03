export class MailError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
