import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../auth/security/decorators/public.decorator';
import { AiConnectionService } from '../application/ai-connection.service';

/** Panel the browser returns to after the provider's sign-in. */
export function aiPanelUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.FRONTEND_URL?.trim();
  const fromCors = env.ALLOWED_ORIGINS?.split(',')[0]?.trim();
  const origin = (explicit || fromCors || 'http://localhost:3005').replace(/\/+$/, '');
  return `${origin}/app/ai`;
}

/**
 * Google redirects the browser here without our JWT, so the route is public.
 * Trust comes from the signed `state`; tokens never reach the browser.
 */
@ApiExcludeController()
@Controller('ai/oauth')
export class AiOAuthCallbackController {
  constructor(private readonly aiConnectionService: AiConnectionService) {}

  @Get('google/callback')
  @Public()
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const outcome = error
      ? ({ ok: false, reason: 'oauth_cancelled' } as const)
      : await this.aiConnectionService.completeOAuth(code, state);
    const target = new URL(aiPanelUrl());
    if (outcome.ok) {
      target.searchParams.set('oauth', outcome.providerId);
    } else {
      target.searchParams.set('oauth', 'error');
      target.searchParams.set('reason', outcome.reason);
    }
    res.redirect(302, target.toString());
  }
}
