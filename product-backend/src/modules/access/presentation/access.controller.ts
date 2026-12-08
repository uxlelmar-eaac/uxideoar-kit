import { Body, Controller, Get, Param, ParseIntPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsString, ValidateNested } from 'class-validator';
import type { AuthPayload } from '../../auth/contracts/auth-payload.interface';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Roles } from '../../auth/security/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/security/guards/roles.guard';
import {
  ModuleAccessService,
  type ModuleAccessEntry,
  type UserAccessView,
} from '../application/module-access.service';
import { MODULE_ACCESS_LEVELS, type ModuleAccessLevel } from '../domain/platform-module';

export class ModuleGrantDto {
  @IsString()
  moduleId!: string;

  @IsIn(MODULE_ACCESS_LEVELS as unknown as string[])
  level!: ModuleAccessLevel;
}

export class SetUserAccessDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ModuleGrantDto)
  grants!: ModuleGrantDto[];
}

/**
 * Root-only surface for deciding what each user may use. The panel root paints
 * this; nothing else in the product reads it yet.
 */
@ApiTags('access')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ROOT')
@Controller('access')
export class AccessController {
  constructor(private readonly moduleAccessService: ModuleAccessService) {}

  /** The catalog as the caller sees it: the panel uses it to hide what is off. */
  @Get('modules')
  modules(@CurrentUser() actor: AuthPayload): Promise<readonly ModuleAccessEntry[]> {
    return this.moduleAccessService.getMyAccess(actor.sub, actor.role);
  }

  /** Effective levels plus the explicit grants for one user. */
  @Get('users/:id')
  userAccess(@Param('id', ParseIntPipe) userId: number): Promise<UserAccessView> {
    return this.moduleAccessService.getUserAccess(userId);
  }

  /** Replaces the user's matrix; a full PUT keeps the panel's save atomic. */
  @Put('users/:id')
  setUserAccess(
    @Param('id', ParseIntPipe) userId: number,
    @Body() body: SetUserAccessDto,
    @CurrentUser() actor: AuthPayload,
  ): Promise<UserAccessView> {
    return this.moduleAccessService.setUserAccess(userId, body.grants, actor.sub, actor.role);
  }
}
