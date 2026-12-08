import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthPayload } from '../../auth/contracts/auth-payload.interface';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Roles } from '../../auth/security/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/security/guards/roles.guard';
import { ChangePasswordDto } from '../../users/contracts/change-password.dto';
import { CreateUserDto } from '../../users/contracts/create-user.dto';
import { UpdateUserDto } from '../../users/contracts/update-user.dto';
import type { RootActor } from '../application/root.service';
import { RootService } from '../application/root.service';

/** Normaliza el payload JWT al actor que consume la capa de auditoría. */
function toActor(payload?: AuthPayload, ip?: string): RootActor {
  return { id: payload?.sub, email: payload?.email, ip };
}

@Controller('root')
@ApiTags('root')
@ApiBearerAuth()
export class RootController {
  constructor(private readonly rootService: RootService) {}

  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.CREATED)
  async createUser(
    @Body() createUserDto: CreateUserDto,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.createUser(createUserDto, toActor(actor, ip));
  }

  @Get('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async getAllUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('role') role?: string,
    @Query('search') search?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return await this.rootService.getAllUsers({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      role,
      search,
      includeDeleted: includeDeleted === 'true',
    });
  }

  @Get('users/email/:email')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async getAllUsersByEmail(
    @Param('email') email: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return await this.rootService.getAllUsersByEmail(email, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      includeDeleted: includeDeleted === 'true',
    });
  }

  @Get('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async getUserById(
    @Param('id', ParseIntPipe) id: number,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return await this.rootService.getUserById(
      id,
      includeDeleted === 'true',
    );
  }

  // Etapa 1: enviar a la papelera (borrado lógico recuperable).
  @Delete('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUser(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor?: AuthPayload,
    @Query('reason') reason?: string,
    @Ip() ip?: string,
  ) {
    return await this.rootService.deleteUser(
      id,
      actor?.sub,
      reason,
      toActor(actor, ip),
    );
  }

  // Etapa 2: marcar para purga definitiva (debe estar ya en la papelera).
  @Post('users/:id/purge-request')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.OK)
  async markUserForPurge(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor?: AuthPayload,
    @Body('reason') reason?: string,
    @Ip() ip?: string,
  ) {
    return await this.rootService.markUserForPurge(
      id,
      actor?.sub,
      reason,
      toActor(actor, ip),
    );
  }

  // Purga física definitiva (irreversible). Solo para usuarios marcados para purga.
  @Delete('users/:id/purge')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.OK)
  async purgeUser(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.purgeUser(id, toActor(actor, ip));
  }

  @Patch('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async updateUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.updateUser(
      id,
      updateUserDto,
      toActor(actor, ip),
    );
  }

  @Patch('users/:id/password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async changeUserPassword(
    @Param('id', ParseIntPipe) id: number,
    @Body() changePasswordDto: ChangePasswordDto,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.changeUserPassword(
      id,
      changePasswordDto,
      toActor(actor, ip),
    );
  }

  @Patch('users/:id/role')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async changeUserRole(
    @Param('id', ParseIntPipe) id: number,
    @Body('role') role: string,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.changeUserRole(
      id,
      role,
      toActor(actor, ip),
    );
  }

  @Post('users/:id/restore')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.OK)
  async restoreUser(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.restoreUser(id, toActor(actor, ip));
  }

  @Get('dashboard')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async getDashboard() {
    return await this.rootService.getDashboard();
  }

  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  async getStats() {
    return await this.rootService.getStats();
  }

  /**
   * Exportación paginada. `pagination.truncated` avisa de que quedan más filas
   * (antes se cortaba en 10.000 en silencio).
   */
  @Post('users/export')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ROOT')
  @HttpCode(HttpStatus.OK)
  async exportUsers(
    @Query('format') format?: string,
    @Query('role') role?: string,
    @Query('includeDeleted') includeDeleted?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ) {
    return await this.rootService.exportUsers(
      {
        format: (format as 'json' | 'csv') || 'json',
        role,
        includeDeleted: includeDeleted === 'true',
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      toActor(actor, ip),
    );
  }
}
