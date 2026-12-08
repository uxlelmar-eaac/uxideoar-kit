import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { catchError, type Observable, throwError } from 'rxjs';

export const isAvatarTableMissing = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  (error.code === 'P2021' || error.code === 'P2022');

/** Until the avatars migration is applied, every avatar call answers 503 with what to run instead of a 500. */
@Injectable()
export class AvatarsMigrationInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) =>
        throwError(() =>
          isAvatarTableMissing(error)
            ? new ServiceUnavailableException({
                code: 'AVATARS_MIGRATION_PENDING',
                message:
                  'Avatares necesita aplicar la migración 20261120060000_avatars (prisma migrate deploy) y reiniciar el backend.',
              })
            : error,
        ),
      ),
    );
  }
}
