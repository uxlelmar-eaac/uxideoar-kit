import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { RateLimiterModule } from 'nestjs-rate-limiter';
import type { RateLimiterOptions } from 'nestjs-rate-limiter';
import { validateEnv } from './common/config/env.validation';
import { CommonHttpModule } from './common/infrastructure/http';
import { AiModule } from './modules/ai/ai.module';
import { AssetsModule } from './modules/assets/assets.module';
import { AuditModule } from './modules/audit/audit.module';
import { AvatarsModule } from './modules/avatars/avatars.module';
import { SubtitlesModule } from './modules/subtitles/subtitles.module';
import { PrismaModule } from './common/infrastructure/database/prisma.module';
import { ObjectStorageModule } from './common/infrastructure/object-storage/object-storage.module';
import { AuthModule } from './modules/auth/auth.module';
import { CreativeModule } from './modules/creative/creative.module';
import { VoicesModule } from './modules/voices/voices.module';
import { LibraryModule } from './modules/library/library.module';
import { JwtAuthGuard } from './modules/auth/security/guards/jwt-auth.guard';
import { RateLimiterIpGuard } from './modules/auth/security/guards/rate-limiter-ip.guard';
import { globalRateLimitPerMinute } from './common/security/global-rate-limit';
import { RolesGuard } from './modules/auth/security/guards/roles.guard';
import { AccessModule } from './modules/access/access.module';
import { HealthModule } from './modules/health/health.module';
import { RenderModule } from './modules/render/render.module';
import { ResearchModule } from './modules/research/research.module';
import { RootModule } from './modules/root/root.module';
import { ScriptsModule } from './modules/scripts/scripts.module';
import { AudioTracksModule } from './modules/audio-tracks/audio-tracks.module';
import { VideosModule } from './modules/videos/videos.module';
import { StoryboardsModule } from './modules/storyboards/storyboards.module';
import { StylesModule } from './modules/styles/styles.module';
import { StudioModule } from './modules/studio/studio.module';
import { ThemeModule } from './modules/theme/theme.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: `.env.${process.env.NODE_ENV}`,
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'production',
      validate: validateEnv,
    }),
    // Primero: instala el middleware de correlación para que `requestId` ya
    // exista cuando se ejecuten guards, interceptores y el filtro de errores.
    CommonHttpModule,
    ObjectStorageModule,
    PrismaModule,
    UsersModule,
    AuthModule,
    AiModule,
    AssetsModule,
    AuditModule,
    HealthModule,
    AccessModule,
    StylesModule,
    StudioModule,
    ResearchModule,
    ScriptsModule,
    AudioTracksModule,
    VideosModule,
    CreativeModule,
    AvatarsModule,
    SubtitlesModule,
    VoicesModule,
    LibraryModule,
    StoryboardsModule,
    RenderModule,
    RootModule,
    ThemeModule,
    RateLimiterModule.register({
      points: globalRateLimitPerMinute(),
      duration: 60,
      errorMessage: 'Too many requests from this IP, please try again later.',
    }),
  ],
  controllers: [],
  providers: [
    /**
     * Orden de los guards globales (Nest los ejecuta en orden de registro):
     *
     * 1. `RateLimiterIpGuard` — limita ANTES de gastar un bcrypt o una consulta.
     *    `nestjs-rate-limiter@3` expone un guard (no un interceptor); se
     *    construye con `useFactory` porque la librería inyecta el `Reflector`
     *    por token string, lo que no resuelve en Nest 11.
     * 2. `JwtAuthGuard` — deny by default; solo pasan las rutas `@Public()`.
     * 3. `RolesGuard` — permisivo salvo que el handler declare `@Roles(...)`.
     */
    {
      provide: APP_GUARD,
      inject: ['RATE_LIMITER_OPTIONS', Reflector],
      useFactory: (options: RateLimiterOptions, reflector: Reflector) =>
        new RateLimiterIpGuard(options, reflector),
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
