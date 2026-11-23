/**
 * The error shape the app already expects.
 *
 * `services/api/client.ts` in the app reads `message` and an optional
 * `field` off the body and puts the field's message under that input. So a
 * duplicate email must come back as `{ message, field: 'email' }` with a 409,
 * or the form shows a banner instead of highlighting the box that is wrong.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly field?: string;
  /** Machine-readable reason, for the few cases where the app must react
   *  differently (e.g. `email_unverified` opens the code screen). */
  readonly code?: string;

  constructor(message: string, status = 400, field?: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
    this.code = code;
  }

  static badRequest(message: string, field?: string) {
    return new ApiError(message, 400, field);
  }

  static unauthorized(message = 'Your session has expired. Please sign in again.') {
    return new ApiError(message, 401);
  }

  static forbidden(message = "You don't have access to that.") {
    return new ApiError(message, 403);
  }

  static notFound(message = "We couldn't find what you were looking for.") {
    return new ApiError(message, 404);
  }

  static conflict(message: string, field?: string) {
    return new ApiError(message, 409, field);
  }

  static tooMany(message = 'Too many attempts. Please wait a moment and try again.') {
    return new ApiError(message, 429);
  }
}
