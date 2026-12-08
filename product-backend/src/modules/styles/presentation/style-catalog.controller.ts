import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { StyleCatalogService } from '../application/style-catalog.service';
import type { StyleCard } from '../domain/style-card';

class CreateUserStyleDto {
  @IsObject()
  card!: Record<string, unknown>;

  @IsString()
  @MinLength(40)
  skillMarkdown!: string;
}

class CloneStyleDto {
  @IsString()
  @MinLength(2)
  newId!: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

@ApiTags('styles')
@Controller('styles')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class StyleCatalogController {
  constructor(private readonly catalog: StyleCatalogService) {}

  @Get('cards')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'List built-in + user style cards' })
  list(@CurrentUser('sub') userId?: number): Promise<StyleCard[]> {
    return this.catalog.listCards(userId);
  }

  @Get('cards/:id')
  @RequiresModule('studio')
  getOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId?: number,
  ): Promise<StyleCard> {
    return this.catalog.getCard(id, userId);
  }

  @Get('cards/:id/skill')
  @RequiresModule('studio')
  getSkill(
    @Param('id') id: string,
    @CurrentUser('sub') userId?: number,
  ): Promise<{ id: string; markdown: string }> {
    return this.catalog.getSkillMarkdown(id, userId);
  }

  @Post('user')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Create or update a user style card' })
  createUser(
    @Body() dto: CreateUserStyleDto,
    @CurrentUser('sub') userId: number,
  ): Promise<StyleCard> {
    return this.catalog.createUserStyle(userId, dto);
  }

  @Post('user/:baseId/clone')
  @RequiresModule('studio')
  clone(
    @Param('baseId') baseId: string,
    @Body() dto: CloneStyleDto,
    @CurrentUser('sub') userId: number,
  ): Promise<StyleCard> {
    return this.catalog.cloneFrom(userId, baseId, dto.newId, {
      title: dto.title,
      description: dto.description,
    });
  }

  @Delete('user/:id')
  @RequiresModule('studio')
  async remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ): Promise<{ ok: true }> {
    await this.catalog.deleteUserStyle(userId, id);
    return { ok: true };
  }
}
