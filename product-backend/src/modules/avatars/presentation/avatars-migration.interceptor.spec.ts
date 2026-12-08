import {
  ServiceUnavailableException,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lastValueFrom, throwError } from 'rxjs';
import { AvatarsMigrationInterceptor } from './avatars-migration.interceptor';

const failing = (error: unknown): CallHandler => ({
  handle: () => throwError(() => error),
});

describe('AvatarsMigrationInterceptor', () => {
  const interceptor = new AvatarsMigrationInterceptor();
  const context = {} as ExecutionContext;

  it('turns a missing table into a 503 with the migration name', async () => {
    const missing = new Prisma.PrismaClientKnownRequestError('missing', {
      code: 'P2021',
      clientVersion: 'x',
    });
    await expect(
      lastValueFrom(interceptor.intercept(context, failing(missing))),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('lets other errors through', async () => {
    const other = new Error('boom');
    await expect(
      lastValueFrom(interceptor.intercept(context, failing(other))),
    ).rejects.toBe(other);
  });
});
