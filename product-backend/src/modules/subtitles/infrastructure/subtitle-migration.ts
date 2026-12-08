import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { catchError, type Observable, throwError } from 'rxjs';

export const SUBTITLES_MIGRATION = '20261120230000_subtitle_styles';

/** Missing table/column/enum value of the subtitles migration (Prisma or raw SQL). */
export const isSubtitleSchemaMissing = (error: unknown): boolean => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2021' || error.code === 'P2022') return true;
    const meta = error.meta as { code?: unknown } | undefined;
    const pgCode = typeof meta?.code === 'string' ? meta.code : '';
    if (error.code === 'P2010' && ['42P01', '42703', '22P02'].includes(pgCode))
      return true;
  }
  const message = error instanceof Error ? error.message : '';
  return (
    /subtitle_|subtitleStyleId|subtitleRanges|SUBTITLE_STYLE|VIDEO_BASE/.test(
      message,
    ) && /does not exist|no existe|invalid input value/i.test(message)
  );
};

export const subtitlesMigrationPending = (): ServiceUnavailableException =>
  new ServiceUnavailableException({
    code: 'SUBTITLES_MIGRATION_PENDING',
    message: `Estilos de subtítulos necesita aplicar la migración ${SUBTITLES_MIGRATION} (prisma migrate deploy) y reiniciar el backend.`,
  });

/** Until the migration is applied, subtitle endpoints answer 503 with what to run instead of a 500. */
@Injectable()
export class SubtitlesMigrationInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            isSubtitleSchemaMissing(error)
              ? subtitlesMigrationPending()
              : error,
          ),
        ),
      );
  }
}
