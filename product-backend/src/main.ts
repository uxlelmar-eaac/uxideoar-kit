import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import * as express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { branding } from './common/config/branding';
import { AllExceptionsFilter } from './common/infrastructure/http/all-exceptions.filter';
import { trustProxySetting } from './common/infrastructure/http/trust-proxy';
import { createValidationPipe } from './common/infrastructure/http/validation-pipe';
import { LoggerWinstonService } from './common/infrastructure/logging/logger-winston.service';
import { assertJwtSecretsConfigured } from './modules/auth/domain/jwt.constants';
import { runRootSeed } from './modules/seeds/seed-root';
import { RECORDING_CONTENT_TYPES } from './modules/voices/domain/voice-recording';

/** Límite de cuerpo de petición: esta API solo recibe JSON pequeño. */
const BODY_LIMIT = '1mb';

const logger = new Logger('Bootstrap');

const isProduction = () => process.env.NODE_ENV === 'production';

/**
 * Modo HTTP local del Kit: la UI llega por `http://127.0.0.1` sin TLS, así que
 * forzar `upgrade-insecure-requests` o enviar HSTS haría que el navegador
 * redirigiera/bloqueara contra un HTTPS que no existe. Solo activa efectos
 * locales; un VPS público (variable ausente o `false`) no cambia nada.
 */
const isLocalHttpMode = () =>
  process.env.LOCAL_HTTP_MODE?.trim().toLowerCase() === 'true';

async function bootstrap() {
  // Falla rápido y ruidosamente si faltan los secretos JWT (el `.env` ya está
  // cargado: `ConfigModule.forRoot()` se ejecutó al importar `AppModule`).
  assertJwtSecretsConfigured();

  logger.log('🌱 Ejecutando seed obligatorio de inicio...');
  await runRootSeed();
  logger.log('✅ Seed obligatorio completado');

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new LoggerWinstonService(),
    bodyParser: false,
  });

  // Next reescribe `/auth/*` y `/backend/*` hacia este proceso: sin confiar en
  // ese salto, el límite por IP vería a todos los clientes como uno solo. En
  // Docker el salto es una IP privada (la imagen fija TRUST_PROXY).
  app.set('trust proxy', trustProxySetting(process.env.TRUST_PROXY));

  // La biblioteca sube la imagen como cuerpo crudo: 6 MB de foto no deben
  // convertirse en 8 MB de JSON. El parser de JSON ignora este content-type.
  app.use(
    '/assets',
    express.raw({
      type: [
        'image/png',
        'image/jpeg',
        'image/webp',
        'audio/mpeg',
        'audio/wav',
        'video/mp4',
        'video/webm',
      ],
      // Clips de escena hasta 40 MB; imágenes y audio siguen en 6 MB (lo valida el dominio).
      limit: '40mb',
    }),
  );

  // Avatar photos and style references arrive raw, like library images.
  app.use(
    /^\/avatars\/[^/]+\/(photos|style-reference)$/,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp'],
      limit: '13mb',
    }),
  );

  // Research uploads are raw PDFs and text files, larger than the JSON body limit.
  app.use(
    /^\/research\/[^/]+\/sources\/file$/,
    express.raw({
      type: ['application/pdf', 'text/plain', 'text/markdown'],
      limit: '10mb',
    }),
  );

  // Microphone recordings arrive raw in whatever container the browser chose (WebM, Ogg, MP4).
  app.use(
    '/voices/library/recordings',
    express.raw({ type: [...RECORDING_CONTENT_TYPES], limit: '7mb' }),
  );

  // Subtitle fonts arrive raw (.ttf/.otf, 5 MB checked by the domain).
  app.use(
    /^\/subtitle-fonts$/,
    express.raw({
      type: [
        'font/ttf',
        'font/otf',
        'font/sfnt',
        'application/x-font-ttf',
        'application/x-font-otf',
        'application/octet-stream',
      ],
      limit: '6mb',
    }),
  );

  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

  app.use(cookieParser());

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      crossOriginEmbedderPolicy: false,
      // La API solo sirve JSON (y Swagger fuera de producción): una CSP
      // restrictiva no rompe nada y neutraliza respuestas HTML inyectadas.
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          formAction: ["'self'"],
          // Swagger UI necesita estilos y scripts inline.
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          upgradeInsecureRequests:
            isProduction() && !isLocalHttpMode() ? [] : null,
        },
      },
      hsts: isLocalHttpMode()
        ? false
        : {
            maxAge: 60 * 60 * 24 * 365, // 1 año
            includeSubDomains: true,
            preload: true,
          },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(createValidationPipe());

  // El frontend de desarrollo corre en 3005 (ver su `.env.example`); el "*" se
  // descarta siempre (no se combina credenciales con origen comodín).
  const allowedOrigins =
    process.env.ALLOWED_ORIGINS?.split(',')
      .map(o => o.trim())
      .filter(origin => origin && origin !== '*') || [];
  const corsOrigins = allowedOrigins.length
    ? allowedOrigins
    : ['http://localhost:3005'];
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  // Swagger solo fuera de producción: no publica el mapa de la API ni permite
  // probar endpoints autenticados desde el navegador en un entorno real.
  if (!isProduction()) {
    const config = new DocumentBuilder()
      .setTitle(`${branding.appName} API`)
      .setDescription('API base — autenticación, usuarios y panel ROOT')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('swagger', app, document);
  }

  const port = process.env.PORT ?? 4005;
  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 Aplicación corriendo en http://0.0.0.0:${port}`);
}
bootstrap().catch(error => {
  logger.error('❌ Error al iniciar la aplicación:', error);
  if (error instanceof Error) {
    logger.error('Stack trace:', error.stack);
  }
  process.exit(1);
});
