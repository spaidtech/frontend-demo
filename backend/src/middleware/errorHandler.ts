import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
    this.name = 'NotFoundError';
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(503, 'SERVICE_UNAVAILABLE', message);
    this.name = 'ServiceUnavailableError';
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

interface PgLikeError {
  code?: string;
  message?: string;
  status?: number;
  type?: string;
}

export function createErrorHandler(isProduction: boolean) {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      });
      return;
    }

    const maybeErr = err as PgLikeError;

    // Handle invalid JSON body from express.json()
    if (err instanceof SyntaxError && maybeErr.status === 400) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body contains malformed JSON',
        },
      });
      return;
    }

    // Handle PostgreSQL constraint/input errors
    if (maybeErr?.code === '22P02') {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Invalid identifier or parameter format',
        },
      });
      return;
    }

    if (maybeErr?.code === '23514' || maybeErr?.code === '23502') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data violates database constraints',
        },
      });
      return;
    }

    if (
      maybeErr?.code === 'ECONNREFUSED' ||
      maybeErr?.code === 'ENOTFOUND' ||
      maybeErr?.code === '57P01' ||
      maybeErr?.code === '57P03'
    ) {
      res.status(503).json({
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database connection is currently unavailable',
        },
      });
      return;
    }

    if (!isProduction) {
      console.error('[Unhandled Error]', err);
    } else {
      console.error('[Unhandled Error]', err instanceof Error ? err.message : 'Unknown error');
    }

    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected internal server error occurred',
      },
    });
  };
}
