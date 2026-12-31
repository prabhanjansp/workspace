import type { Request, Response } from 'express';
import { asyncHandler, sendSuccess } from '../../shared/http/apiResponse.js';
import { HealthService } from './health.service.js';

export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  check = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { statusCode, payload } = await this.healthService.getHealth();
    const message =
      payload.status === 'ok'
        ? 'WorkSpace API is healthy'
        : 'WorkSpace API is running in degraded mode (database disconnected)';

    sendSuccess(res, req, payload, message, statusCode);
  });
}
