import { Request, Response, NextFunction } from 'express';
import { AppError, diagnoseDatabaseError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  const mysqlErr = err as { code?: string; errno?: number; message?: string; sqlState?: string };
  if (mysqlErr && (mysqlErr.code || mysqlErr.sqlState || typeof mysqlErr.errno === 'number')) {
    const diag = diagnoseDatabaseError(err);
    logger.error('Database error handled by middleware', {
      path: req.originalUrl,
      method: req.method,
      code: diag.code,
      reason: diag.possibleReason,
    });
    res.status(diag.httpStatus).json({
      success: false,
      error: {
        code: diag.code,
        title: diag.title,
        message: diag.possibleReason,
        suggestedSolutions: diag.suggestedSolutions,
      },
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'An unexpected server error occurred';
  logger.error('Unhandled server error', {
    path: req.originalUrl,
    method: req.method,
    message,
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : message,
    },
  });
}
