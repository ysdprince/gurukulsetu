import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: err.issues[0]?.message || 'Invalid input',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
    });
    return;
  }

  const anyErr = err as { status?: number; code?: string; message?: string };
  if (anyErr?.status && anyErr.status >= 400 && anyErr.status < 500) {
    res.status(anyErr.status).json({
      code: anyErr.code || 'BAD_REQUEST',
      message: anyErr.message || 'Request failed',
    });
    return;
  }

  console.error('Unhandled API Error:', err);
  res.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred on the server.',
  });
}
