export interface AppErrorOptions {
  code: string;
  statusCode: number;
  isOperational?: boolean | undefined;
  details?: Record<string, unknown> | undefined;
  cause?: unknown;
}

/**
 * Base operational error for all PricePulse services.
 */
export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details: Record<string, unknown> | undefined;

  public constructor(message: string, options: AppErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.isOperational = options.isOperational ?? true;
    this.details = options.details;
  }
}

export class ValidationError extends AppError {
  public constructor(
    message = 'Validation failed',
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message, {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      isOperational: true,
      details,
      cause,
    });
  }
}

export class UnauthorizedError extends AppError {
  public constructor(message = 'Unauthorized', details?: Record<string, unknown>) {
    super(message, {
      code: 'UNAUTHORIZED',
      statusCode: 401,
      isOperational: true,
      details,
    });
  }
}

export class NotFoundError extends AppError {
  public constructor(message = 'Resource not found', details?: Record<string, unknown>) {
    super(message, {
      code: 'NOT_FOUND',
      statusCode: 404,
      isOperational: true,
      details,
    });
  }
}

export class ConflictError extends AppError {
  public constructor(message = 'Resource already exists', details?: Record<string, unknown>) {
    super(message, {
      code: 'CONFLICT',
      statusCode: 409,
      isOperational: true,
      details,
    });
  }
}

export class RateLimitError extends AppError {
  public constructor(message = 'Rate limit exceeded', details?: Record<string, unknown>) {
    super(message, {
      code: 'RATE_LIMITED',
      statusCode: 429,
      isOperational: true,
      details,
    });
  }
}

export class BlockedBySourceError extends AppError {
  public constructor(
    message = 'Target marketplace presented an access control or bot challenge',
    details?: Record<string, unknown>,
  ) {
    super(message, {
      code: 'BLOCKED_BY_SOURCE',
      statusCode: 502,
      isOperational: true,
      details,
    });
  }
}

export class ExternalServiceError extends AppError {
  public constructor(
    message = 'External service request failed',
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message, {
      code: 'EXTERNAL_SERVICE_ERROR',
      statusCode: 502,
      isOperational: true,
      details,
      cause,
    });
  }
}

export class DatabaseError extends AppError {
  public constructor(
    message = 'Database operation failed',
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message, {
      code: 'DATABASE_ERROR',
      statusCode: 500,
      isOperational: false,
      details,
      cause,
    });
  }
}

export function isOperationalError(error: unknown): boolean {
  return error instanceof AppError && error.isOperational;
}
