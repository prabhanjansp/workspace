import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ApiSuccessResponse } from '../types/api.js';

export function sendSuccess<T>(
  res: Response,
  req: Request,
  data: T,
  message = 'Operation successful',
  statusCode = 200,
): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    message,
    meta: req.requestId ? { requestId: req.requestId } : undefined,
  };
  res.status(statusCode).json(payload);
}

export function sendCreated<T>(
  res: Response,
  req: Request,
  data: T,
  message = 'Resource created',
): void {
  sendSuccess(res, req, data, message, 201);
}

/**
 * Wraps async Express handlers so rejected promises always route to centralized errorHandler.
 */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}
