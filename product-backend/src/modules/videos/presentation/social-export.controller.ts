import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsString,
} from 'class-validator';
import { RateLimit } from 'nestjs-rate-limiter';
import { RENDER_RATE_LIMIT } from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { SocialExportService } from '../application/social-export.service';
import { SOCIAL_ASPECTS } from '../domain/social-export';
import { PUBLISH_PLATFORMS } from '../domain/video';

export class SocialExportDto {
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @IsIn(SOCIAL_ASPECTS, { each: true })
  aspects!: string[];

  @IsBoolean()
  burnSubtitles!: boolean;

  @IsArray()
  @ArrayMaxSize(4)
  @IsIn(PUBLISH_PLATFORMS, { each: true })
  platforms!: string[];
}

@ApiTags('videos')
@Controller('videos')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class SocialExportController {
  constructor(private readonly exports: SocialExportService) {}

  @Post('social-export/:projectId')
  @RateLimit(RENDER_RATE_LIMIT)
  @ApiOperation({
    summary: 'Export a project to 9:16, 1:1 and 16:9 with texts per platform',
  })
  export(
    @CurrentUser('sub') userId: number,
    @Param('projectId') projectId: string,
    @Body() dto: SocialExportDto,
  ) {
    return this.exports.export(userId, projectId, dto);
  }
}
