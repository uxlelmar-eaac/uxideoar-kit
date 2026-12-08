import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { PresenterPortraitService } from '../application/presenter-portrait.service';
import {
  AVATAR_DESCRIPTION_MAX,
  AVATAR_KINDS,
  AVATAR_STYLE_PRESETS,
} from '../domain/avatar.rules';

export class PortraitFromShotDto {
  @IsUUID()
  avatarId!: string;

  @IsUUID()
  shotId!: string;
}

export class GeneratePortraitDto {
  @IsString()
  @MaxLength(AVATAR_DESCRIPTION_MAX)
  description!: string;

  @IsOptional()
  @IsIn(AVATAR_KINDS)
  kind?: string;

  @IsOptional()
  @IsIn(AVATAR_STYLE_PRESETS)
  stylePreset?: string;
}

/** Presenter portraits made with the avatar pipeline (PLAN-AVATARS phase 6). */
@ApiTags('avatars')
@Controller('presenters/portrait')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class PresenterPortraitController {
  constructor(private readonly portraits: PresenterPortraitService) {}

  @Post('generate')
  @ApiOperation({
    summary: 'Generate a transparent presenter portrait into the library',
  })
  generate(
    @CurrentUser('sub') userId: number,
    @Body() dto: GeneratePortraitDto,
  ) {
    return this.portraits.generate(userId, dto);
  }

  @Post('from-shot')
  @ApiOperation({
    summary: 'Copy an approved avatar shot as a library portrait',
  })
  fromShot(
    @CurrentUser('sub') userId: number,
    @Body() dto: PortraitFromShotDto,
  ) {
    return this.portraits.fromShot(userId, dto.avatarId, dto.shotId);
  }
}
