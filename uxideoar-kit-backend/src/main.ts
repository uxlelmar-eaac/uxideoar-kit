import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { kitEnvFile } from './common/config/kit-paths';
import { getSessionToken } from './common/security/kit-session-token';
import { KitExceptionFilter } from './common/infrastructure/http/kit-exception.filter';

/**
 * API local de control del Kit (NestJS). Escucha EXCLUSIVAMENTE en
 * `127.0.0.1:${KIT_API_PORT:-4080}`; jamás en `0.0.0.0`. Toda ruta exige
 * `X-Kit-Token` salvo `GET /health`. CORS solo para el panel local.
 */

const logger = new Logger('KitApi');

const envPort = (name: string, fallback: number): number => {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

async function bootstrap(): Promise<void> {
  const apiPort = envPort('KIT_API_PORT', 4080);
  const uiPort = envPort('KIT_UI_PORT', 3080);
  const panelPort = envPort('KIT_PANEL_PORT', 3081);

  // El token de sesión se materializa ANTES de aceptar peticiones: si no hay
  // variable de entorno, queda persistido en <kitHome>/.session-token (0600).
  await getSessionToken();

  const app = await NestFactory.create(AppModule, { logger: false });

  // Tráfico loopback HTTP: helmet sin upgrade-insecure-requests ni HSTS.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      hsts: false,
    }),
  );

  // CORS: solo los orígenes locales del Kit.
  app.enableCors({
    origin: [
      `http://127.0.0.1:${uiPort}`,
      `http://localhost:${uiPort}`,
      `http://127.0.0.1:${panelPort}`,
      `http://localhost:${panelPort}`,
    ],
    credentials: false,
  });

  app.useGlobalFilters(new KitExceptionFilter());

  await app.listen(apiPort, '127.0.0.1');
  logger.log(`API de control del Kit en http://127.0.0.1:${apiPort}`);
  logger.log(`.env del stack: ${kitEnvFile()}`);
}

bootstrap().catch((error: unknown) => {
  // NestFactory({ logger: false }) silencia Logger; volcamos a stderr siempre.
  console.error('No se pudo iniciar la API de control del Kit:', error);
  logger.error('No se pudo iniciar la API de control del Kit:', error);
  process.exit(1);
});
