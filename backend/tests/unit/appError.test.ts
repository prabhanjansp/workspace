import { describe, expect, it } from 'vitest';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/shared/errors/AppError.js';

describe('AppError hierarchy', () => {
  it('maps HTTP status codes and error codes consistently', () => {
    const validation = new ValidationError('Bad input', [{ field: 'email', message: 'Invalid' }]);
    expect(validation).toBeInstanceOf(AppError);
    expect(validation.statusCode).toBe(400);
    expect(validation.code).toBe('VALIDATION_ERROR');
    expect(validation.details).toHaveLength(1);

    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new ForbiddenError().statusCode).toBe(403);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ConflictError().statusCode).toBe(409);
  });
});
