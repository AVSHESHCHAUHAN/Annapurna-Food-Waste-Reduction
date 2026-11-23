import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors.js';
import { env } from '../config/env.js';

/**
 * Turns anything thrown in a route into the body the app knows how to read.
 *
 * Two rules it never breaks:
 *  - a validation failure names the field, so the form can highlight it
 *  - an unexpected error never leaks its message to the client, because
 *    driver and database errors happily include connection strings and
 *    collection contents
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // Express only treats this as an error handler if it declares four
  // parameters, so `next` stays even though it is unused.
  _next: NextFunction
) {
  if (err instanceof ApiError) {
    res.status(err.status).json({
      message: err.message,
      ...(err.field ? { field: err.field } : {}),
      ...(err.code ? { code: err.code } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const first = err.errors[0];
    res.status(400).json({
      message: first?.message ?? 'Some of that does not look right.',
      ...(first?.path?.length ? { field: String(first.path[0]) } : {}),
    });
    return;
  }

  // A duplicate key from Mongo is a real, expected outcome — two people
  // registering the same email at once — not a server fault.
  if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
    const key = Object.keys((err as { keyPattern?: Record<string, unknown> }).keyPattern ?? {})[0];
    res.status(409).json({
      message: 'That already exists.',
      ...(key ? { field: key } : {}),
    });
    return;
  }

  // body-parser's own errors are the client's mistakes, not server faults:
  // a body over the limit, or text that is not JSON. They carry a `type`
  // and a 4xx `status`. Without this they were logged as crashes (500).
  const parse = err as { type?: unknown; status?: unknown };
  if (typeof parse?.type === 'string' && typeof parse.status === 'number' && parse.status >= 400 && parse.status < 500) {
    res.status(parse.status).json({
      message: parse.type === 'entity.too.large' ? 'That is too large to send.' : 'That request could not be read.',
    });
    return;
  }

  // Anything reaching here is a bug. Log it in full, tell the client nothing.
  console.error('[unhandled]', err);
  res.status(500).json({
    message: 'Something went wrong on our side. Please try again.',
    ...(env.isProduction ? {} : { detail: err instanceof Error ? err.message : String(err) }),
  });
}

/** Any path that is not a route. */
export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: "We couldn't find what you were looking for." });
}
