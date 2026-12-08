import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import {
  VISUAL_STYLE_IDS,
  visualStyleOrNull,
  withVisualStyle,
  type VisualStyleId,
} from '../../render/domain/visual-style';
import { AssetView } from '../../assets/application/asset.service';
import { ImageGenerationService } from '../application/image-generation.service';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { Roles } from '../../auth/security/decorators/roles.decorator';
import { RolesGuard } from '../../auth/security/guards/roles.guard';
import {
  AiConnectionService,
  type AiProviderView,
  type AiVerifyResult,
} from '../application/ai-connection.service';
import type { GoogleProject } from '../infrastructure/google-oauth.client';
import type {
  SubscriptionAction,
  SubscriptionEngineView,
} from '../infrastructure/subscription-agents';
import { RateLimit } from 'nestjs-rate-limiter';
import { IMAGE_RATE_LIMIT } from '../../../common/security/costly-rate-limits';

const SUBSCRIPTION_ACTIONS: readonly SubscriptionAction[] = ['login', 'code', 'cancel', 'logout'];

/** The code some vendors show after sign-in, pasted back to their agent. */
export class SubscriptionCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  readonly code?: string;
}

/** Body for connecting a provider. `baseUrl` and `model` are optional overrides. */
export class ConnectAiProviderDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  readonly apiKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  readonly baseUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  readonly model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  readonly projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  readonly location?: string;
}

/** One still, stored in the caller's library. */
export class GenerateImageDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  readonly prompt!: string;

  /** Visual style of the video, so a regenerated scene matches the others. */
  @IsOptional()
  @IsIn(VISUAL_STYLE_IDS)
  readonly visualStyleId?: VisualStyleId;
}

/** What the root panel needs: who connected what, and the catalog. */
interface AiOverview {
  readonly connections: Array<{
    userId: number;
    email: string;
    providerId: string;
    status: string;
    model: string;
  }>;
}

@ApiTags('ai')
@Controller('ai')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class AiController {
  constructor(
    private readonly aiConnectionService: AiConnectionService,
    private readonly images: ImageGenerationService,
  ) {}

  @Get('providers')
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Catalog of AI providers with this user connection state' })
  providers(@CurrentUser('sub') userId: number): Promise<AiProviderView[]> {
    return this.aiConnectionService.providers(userId);
  }

  @Post('images')
  @RateLimit(IMAGE_RATE_LIMIT)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Generate one still with the user key and store it' })
  generate(
    @CurrentUser('sub') userId: number,
    @Body() dto: GenerateImageDto,
  ): Promise<AssetView> {
    return this.images.generate(
      userId,
      withVisualStyle(dto.prompt, visualStyleOrNull(dto.visualStyleId)),
    );
  }

  @Put('providers/:providerId')
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Connect or replace a provider key for this user' })
  connect(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
    @Body() dto: ConnectAiProviderDto,
  ): Promise<AiProviderView> {
    return this.aiConnectionService.connect(userId, providerId, dto);
  }

  @Post('providers/:providerId/oauth/start')
  @HttpCode(200)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Open the official sign-in of an OAuth provider' })
  startOAuth(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): { authorizeUrl: string } {
    return this.aiConnectionService.startOAuth(userId, providerId);
  }

  @Get('providers/:providerId/oauth/projects')
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Cloud projects of the signed-in account' })
  oauthProjects(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): Promise<GoogleProject[]> {
    return this.aiConnectionService.listOAuthProjects(userId, providerId);
  }

  @Get('providers/:providerId/subscription')
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Official agent, account, plan and limits of a subscription' })
  subscription(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): Promise<SubscriptionEngineView> {
    return this.aiConnectionService.subscription(userId, providerId);
  }

  @Post('providers/:providerId/subscription/:action')
  @HttpCode(200)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Sign a subscription in or out with its official agent' })
  subscriptionAction(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
    @Param('action') action: string,
    @Body() dto: SubscriptionCodeDto,
  ): Promise<SubscriptionEngineView> {
    if (!SUBSCRIPTION_ACTIONS.includes(action as SubscriptionAction)) {
      throw new NotFoundException(`Acción desconocida: ${action}`);
    }
    return this.aiConnectionService.subscription(
      userId,
      providerId,
      action as SubscriptionAction,
      dto.code,
    );
  }

  @Post('providers/:providerId/script-slot')
  @HttpCode(200)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Use this saved connection for scripts' })
  assignScriptSlot(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): Promise<AiProviderView> {
    return this.aiConnectionService.assignScriptSlot(userId, providerId);
  }

  @Post('providers/:providerId/verify')
  @HttpCode(200)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Prove the stored key against the provider' })
  verify(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): Promise<AiVerifyResult> {
    return this.aiConnectionService.verify(userId, providerId);
  }

  @Delete('providers/:providerId')
  @HttpCode(204)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Forget a connected provider' })
  disconnect(
    @CurrentUser('sub') userId: number,
    @Param('providerId') providerId: string,
  ): Promise<void> {
    return this.aiConnectionService.disconnect(userId, providerId);
  }

  /** Only root: an overview without secrets, for support and auditing. */
  @Get('overview')
  @UseGuards(RolesGuard)
  @Roles('ROOT')
  @ApiOperation({ summary: 'Every AI connection, without secrets (root only)' })
  async overview(): Promise<AiOverview> {
    return { connections: await this.aiConnectionService.overview() };
  }
}
