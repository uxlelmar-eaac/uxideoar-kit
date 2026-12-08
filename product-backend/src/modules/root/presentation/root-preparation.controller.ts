import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import {
  setSidecarEnabled,
  switchedOffSidecars,
} from '../../../common/infrastructure/sidecar/sidecar-switches';
import type { AuthPayload } from '../../auth/contracts/auth-payload.interface';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Roles } from '../../auth/security/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/security/guards/roles.guard';
import { RootAuditService } from '../application/root.audit.service';
import {
  attachPreparationActions,
  planInstall,
  sidecarUrlVarOf,
  type PreparationReportWithActions,
} from '../domain/preparation-actions';
import { evaluatePreparation } from '../domain/preparation-checks';
import { PreparationFactsProbe } from '../infrastructure/preparation-facts.probe';
import {
  PreparationInstaller,
  type InstallJob,
} from '../infrastructure/preparation-installer';
import { PreparationPlatformProbe } from '../infrastructure/preparation-platform.probe';

class SetPreparationSwitchDto {
  @IsBoolean()
  enabled!: boolean;
}

const toActor = (payload?: AuthPayload, ip?: string) => ({
  id: payload?.sub,
  email: payload?.email,
  ip,
});

@Controller('root')
@ApiTags('root')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ROOT')
export class RootPreparationController {
  constructor(
    private readonly facts: PreparationFactsProbe,
    private readonly platform: PreparationPlatformProbe,
    private readonly installer: PreparationInstaller,
    private readonly audit: RootAuditService,
  ) {}

  @Get('preparation')
  @ApiOperation({
    summary: 'What this server has of what Uxideoar needs to run',
    description:
      'Runtime, system tools, database and migrations, required variables (set or not, never their value), storage folders and sidecars, plus what an install button can do on this platform.',
  })
  async getPreparation(): Promise<PreparationReportWithActions> {
    const [facts, platform] = await Promise.all([
      this.facts.collect(),
      this.platform.detect(),
    ]);
    return attachPreparationActions(
      evaluatePreparation(facts),
      platform,
      switchedOffSidecars(),
    );
  }

  @Get('preparation/install')
  @ApiOperation({ summary: 'The latest install job, running or finished' })
  getInstallJob(): { job: InstallJob | null } {
    return { job: this.installer.current() };
  }

  @Post('preparation/install/:checkId')
  @ApiOperation({
    summary: 'Runs the allowlisted install recipe of one check on this server',
  })
  async install(
    @Param('checkId') checkId: string,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ): Promise<{ job: InstallJob }> {
    const [facts, platform] = await Promise.all([
      this.facts.collect(),
      this.platform.detect(),
    ]);
    const report = evaluatePreparation(facts);
    if (!report.checks.some(check => check.id === checkId)) {
      throw new BadRequestException({
        code: 'unknown_check',
        message: 'Esa pieza no existe.',
      });
    }
    const result = planInstall(checkId, platform, report.checks);
    if (!('plan' in result)) {
      throw new BadRequestException({
        code: 'install_not_available',
        reason: result.blockedReason,
        message: 'Esta pieza no se puede instalar desde aquí en este servidor.',
      });
    }
    const job = this.installer.start(checkId, result.plan, () =>
      this.platform.forget(),
    );
    this.audit.audit(toActor(actor, ip), {
      action: 'ROOT_PREPARATION_INSTALL',
      level: 'WARNING',
      message: `ROOT started installing ${checkId} on the server`,
      context: { checkId, jobId: job.id, platform: platform.label },
    });
    return { job };
  }

  @Put('preparation/switches/:checkId')
  @ApiOperation({
    summary: 'Turns an optional engine on or off without editing the .env',
  })
  setSwitch(
    @Param('checkId') checkId: string,
    @Body() body: SetPreparationSwitchDto,
    @CurrentUser() actor?: AuthPayload,
    @Ip() ip?: string,
  ): { checkId: string; isEnabled: boolean } {
    const urlVar = sidecarUrlVarOf(checkId);
    if (!urlVar) {
      throw new BadRequestException({
        code: 'not_switchable',
        message: 'Esta pieza no se puede apagar.',
      });
    }
    setSidecarEnabled(urlVar, body.enabled);
    this.audit.audit(toActor(actor, ip), {
      action: 'ROOT_PREPARATION_SWITCH',
      level: 'INFO',
      message: `ROOT turned ${checkId} ${body.enabled ? 'on' : 'off'}`,
      context: { checkId, isEnabled: body.enabled },
    });
    return { checkId, isEnabled: body.enabled };
  }
}
