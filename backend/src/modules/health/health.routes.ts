import { Router } from 'express';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import type { DatabaseHealthChecker } from './health.types.js';

export function createHealthRouter(dbChecker?: DatabaseHealthChecker): Router {
  const router = Router();
  const service = new HealthService(dbChecker);
  const controller = new HealthController(service);

  router.get('/', controller.check);

  return router;
}
