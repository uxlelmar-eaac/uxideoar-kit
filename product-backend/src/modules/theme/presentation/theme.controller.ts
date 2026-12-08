import {
  Body,
  Controller,
  Delete,
  Get,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { RequestWithUser } from '../../auth/contracts/request-with-user.interface';
import { getUserId } from '../../auth/utils/request-user.helpers';
import { ThemeService } from '../application/theme.service';
import { UpdateSidebarDto } from '../contracts/update-sidebar.dto';
import { UpdateThemeDto } from '../contracts/update-theme.dto';

/**
 * Configuración de tema (colores) por usuario autenticado.
 * Todos los endpoints operan sobre el usuario del JWT — nunca sobre otro.
 */
@Controller('theme')
@ApiTags('theme')
@UseGuards(JwtAuthGuard)
export class ThemeController {
  constructor(private readonly themeService: ThemeService) {}

  /** Overrides de color del usuario actual. */
  @Get('me')
  async getMine(@Req() req: RequestWithUser) {
    return this.themeService.getMyTheme(this.requireUserId(req));
  }

  /** Guarda (upsert) los overrides de color del usuario actual. */
  @Put('me')
  async updateMine(@Req() req: RequestWithUser, @Body() dto: UpdateThemeDto) {
    return this.themeService.updateMyTheme(
      this.requireUserId(req),
      dto.overrides,
    );
  }

  /** Restaura los colores por defecto del sistema para el usuario actual. */
  @Delete('me')
  async resetMine(@Req() req: RequestWithUser) {
    return this.themeService.resetMyTheme(this.requireUserId(req));
  }

  /** Preferencias de sidebar del usuario actual (o defaults si nunca guardó). */
  @Get('me/sidebar')
  async getMySidebar(@Req() req: RequestWithUser) {
    return this.themeService.getMySidebar(this.requireUserId(req));
  }

  /** Guarda (upsert) las preferencias de sidebar del usuario actual. */
  @Put('me/sidebar')
  async saveMySidebar(
    @Req() req: RequestWithUser,
    @Body() dto: UpdateSidebarDto,
  ) {
    return this.themeService.saveMySidebar(this.requireUserId(req), {
      position: dto.position,
      linkOrder: dto.linkOrder,
      hidden: dto.hidden,
      collapsedGroups: dto.collapsedGroups,
    });
  }

  private requireUserId(req: RequestWithUser): number {
    const userId = getUserId(req);
    if (!userId) {
      throw new UnauthorizedException('No autenticado');
    }
    return userId;
  }
}
