import { Command } from 'commander';
import { DockerCliAdapter } from './common/infrastructure/docker-cli.adapter';
import type { DockerCliPort } from './common/infrastructure/docker-cli.port';
import { openInBrowser } from './common/infrastructure/browser-open.adapter';
import { productAppUrl } from './common/domain/product-app-url';
import { EnsureKitEnvUseCase } from './modules/config/application/ensure-kit-env.use-case';
import {
  ReadConfigUseCase,
  UpdateConfigUseCase,
} from './modules/config/application/config.use-cases';
import { RunDoctorUseCase } from './modules/doctor/application/run-doctor.use-case';
import { CloudSyncService } from './modules/cloud-sync/application/cloud-sync.service';
import { StackStatusReader } from './modules/stack/infrastructure/stack-status.reader';
import { StackLifecycleUseCases } from './modules/stack/application/stack-lifecycle.use-cases';
import { BackupUseCases } from './modules/backup/application/backup.use-cases';
import { RestoreBackupUseCase } from './modules/backup/application/restore-backup.use-case';
import { ResetDataUseCase } from './modules/reset/application/reset-data.use-case';
import {
  ShortcutsService,
  parseShortcutTypes,
} from './modules/shortcuts/application/shortcuts.service';
import { UninstallUseCase } from './modules/uninstall/application/uninstall.use-case';
import { readKitConfig } from './common/config/kit-config.store';
import { exitWithError, printDoctor, printStatus } from './cli/format';
import { runPanel, stopPanelDaemon } from './cli/panel.command';

/**
 * CLI `uxideoar-kit`. Reutiliza EXACTAMENTE los mismos casos de uso que la API
 * local (sin duplicar lógica). Códigos de salida: 0 éxito, 1 error de
 * ejecución, 2 doctor con prerequisito requerido en falta, 3 sin `--yes`.
 */
const program = new Command();

program
  .name('uxideoar-kit')
  .description(
    'Uxideoar Kit: instala y controla Uxideoar en tu equipo con Docker.',
  )
  .version('0.3.1');

interface CliDeps {
  docker: DockerCliPort;
  doctor: RunDoctorUseCase;
  lifecycle: StackLifecycleUseCases;
  statusReader: StackStatusReader;
  backups: BackupUseCases;
  restore: RestoreBackupUseCase;
  resetData: ResetDataUseCase;
  uninstall: UninstallUseCase;
  readConfig: ReadConfigUseCase;
  updateConfig: UpdateConfigUseCase;
}

const buildDeps = (): CliDeps => {
  const docker = new DockerCliAdapter();
  const ensureKitEnv = new EnsureKitEnvUseCase();
  const statusReader = new StackStatusReader(docker);
  return {
    docker,
    doctor: new RunDoctorUseCase(docker),
    lifecycle: new StackLifecycleUseCases(docker, ensureKitEnv, statusReader),
    statusReader,
    backups: new BackupUseCases(docker),
    restore: new RestoreBackupUseCase(docker),
    resetData: new ResetDataUseCase(docker, statusReader),
    uninstall: new UninstallUseCase(docker),
    readConfig: new ReadConfigUseCase(),
    updateConfig: new UpdateConfigUseCase(ensureKitEnv),
  };
};

const humanBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
};

const main = async (): Promise<void> => {
  const deps = buildDeps();

  program
    .command('panel')
    .alias('open')
    .description(
      'Levanta el servicio local en segundo plano (sin terminal), auto-inicia Uxideoar y abre la app (/app).',
    )
    .option('--no-open', 'No abrir el navegador automáticamente')
    .option(
      '--foreground',
      'Mantener el servicio en primer plano (para depuración)',
    )
    .action(async (options: { open: boolean; foreground?: boolean }) => {
      await runPanel({
        noOpen: !options.open,
        foreground: options.foreground === true,
      });
    });

  program
    .command('close')
    .description('Cierra el servicio local en segundo plano del Kit.')
    .action(async () => {
      const stopped = await stopPanelDaemon();
      console.log(
        stopped
          ? 'Servicio local de Uxideoar cerrado.'
          : 'No había ningún servicio local en segundo plano activo.',
      );
    });

  program
    .command('shortcuts')
    .alias('accesos')
    .description(
      'Configura accesos directos (menú de aplicaciones, escritorio, barra/dock) sin terminal.',
    )
    .option(
      '--set <list>',
      'Lista separada por comas: menu,desktop,taskbar (o "none" para quitar todos)',
    )
    .option('--remove', 'Elimina todos los accesos directos creados')
    .option('--json', 'Salida JSON')
    .action(
      async (options: { set?: string; remove?: boolean; json?: boolean }) => {
        const shortcuts = new ShortcutsService();
        if (options.remove) {
          const res = await shortcuts.removeAll();
          if (options.json) console.log(JSON.stringify(res, null, 2));
          else console.log('Accesos directos eliminados.');
          return;
        }
        if (typeof options.set === 'string') {
          const types = parseShortcutTypes(options.set);
          const res = await shortcuts.apply(types);
          if (options.json) {
            console.log(JSON.stringify(res, null, 2));
            return;
          }
          const active = res.status.options
            .filter(o => o.installed)
            .map(o => o.label);
          console.log(
            active.length > 0
              ? `Accesos directos configurados: ${active.join(', ')}.`
              : 'No se dejaron accesos directos activos.',
          );
          for (const warn of res.warnings) {
            console.warn(`Aviso: ${warn}`);
          }
          return;
        }
        const status = await shortcuts.getStatus();
        if (options.json) {
          console.log(JSON.stringify(status, null, 2));
          return;
        }
        for (const opt of status.options) {
          const mark = opt.installed ? '[x]' : '[ ]';
          console.log(`${mark} ${opt.label} (${opt.type})`);
          if (opt.note) console.log(`    ${opt.note}`);
        }
      },
    );

  program
    .command('link')
    .description(
      'Vincula este Kit con tu cuenta web de Uxideoar usando un código 1-Click.',
    )
    .requiredOption('--code <code>', 'Código UXK-XXXXXX generado desde la web')
    .option(
      '--cloud <url>',
      'URL personalizada de la API en la nube (opcional)',
    )
    .action(async (options: { code: string; cloud?: string }) => {
      try {
        const cloud = new CloudSyncService(deps.doctor);
        const res = await cloud.exchangePairing({
          code: options.code,
          ...(options.cloud ? { cloudApiUrl: options.cloud } : {}),
        });
        if (res.status === 'approved') {
          console.log(
            `Kit vinculado correctamente (dispositivo: ${res.deviceId}).`,
          );
        } else {
          console.log('Código aún pendiente de aprobación en la web.');
          process.exit(1);
        }
      } catch (err) {
        exitWithError(err);
      }
    });

  program
    .command('doctor')
    .description(
      'Comprueba los prerequisitos del equipo (Docker, puertos, disco).',
    )
    .option('--json', 'Salida JSON para scripts')
    .action(async (options: { json?: boolean }) => {
      const report = await deps.doctor.execute();
      if (options.json) console.log(JSON.stringify(report, null, 2));
      else printDoctor(report);
      process.exit(report.ready ? 0 : 2);
    });

  program
    .command('start')
    .description('Inicia el stack de Uxideoar (base de datos, API y UI).')
    .option(
      '--profile <id>',
      'Activa un perfil adicional (voz, motion, manim, avatares, worker, gpu)',
    )
    .option(
      '--local-build',
      'Construye las imágenes contra los repos hermanos (desarrollo)',
    )
    .option('--no-open', 'No abrir el navegador al terminar')
    .action(
      async (options: {
        profile?: string;
        localBuild?: boolean;
        open: boolean;
      }) => {
        const config = await deps.readConfig.execute();
        const result = await deps.lifecycle.start({
          profiles: options.profile
            ? [...config.activeProfiles, options.profile]
            : config.activeProfiles,
          localBuild: options.localBuild ?? config.localBuild,
        });
        const appUrl = productAppUrl(result.uiUrl);
        console.log(`\nUxideoar está activo: ${appUrl}`);
        console.log(
          'Configuración local del Kit: uxideoar-kit panel (puerto KIT_PANEL_PORT).',
        );
        if (result.initialRootCredentials) {
          console.log(
            '\n(Nota) Usuario seed en ~/.uxideoar-kit/.env — solo relevante si la UI del producto pide login.',
          );
        }
        if (options.open) await openInBrowser(appUrl);
      },
    );

  program
    .command('stop')
    .description('Detiene el stack (los datos se conservan).')
    .action(async () => {
      await deps.lifecycle.stop();
      console.log('\nStack detenido.');
    });

  program
    .command('restart')
    .description('Reinicia el stack completo.')
    .action(async () => {
      const result = await deps.lifecycle.restart();
      console.log(`\nStack reiniciado: ${productAppUrl(result.uiUrl)}`);
    });

  program
    .command('status')
    .description(
      'Muestra si el stack está activo y la salud de sus contenedores.',
    )
    .option('--json', 'Salida JSON para scripts')
    .action(async (options: { json?: boolean }) => {
      const status = await deps.lifecycle.status();
      if (options.json) console.log(JSON.stringify(status, null, 2));
      else printStatus(status);
    });

  program
    .command('logs')
    .description('Muestra los registros del stack (por defecto, en vivo).')
    .argument('[service]', 'Servicio: backend, frontend, db o un sidecar')
    .option('--tail <n>', 'Líneas finales a mostrar', '200')
    .option('--no-follow', 'No seguir en vivo; solo imprime y sale')
    .action(
      async (
        service: string | undefined,
        options: { tail: string; follow: boolean },
      ) => {
        if (!options.follow) {
          const result = await deps.docker.compose(
            ['logs', '--tail', options.tail, ...(service ? [service] : [])],
            {},
          );
          console.log(result.stdout || result.stderr);
          return;
        }
        await followLogs(deps.docker, service, Number(options.tail));
      },
    );

  program
    .command('update')
    .description('Descarga las imágenes nuevas y aplica la actualización.')
    .action(async () => {
      console.log('Descargando imágenes ...');
      const result = await deps.lifecycle.update();
      console.log(`\nActualización aplicada: ${result.timestamp}`);
    });

  program
    .command('backup')
    .description('Crea un respaldo completo (base de datos + archivos).')
    .option('--include-renders', 'Incluye también los videos renderizados')
    .action(async (options: { includeRenders?: boolean }) => {
      console.log('Creando respaldo (puede tardar varios minutos) ...');
      const summary = await deps.backups.create(
        options.includeRenders === true,
      );
      console.log(
        `\nRespaldo ${summary.id} creado (${humanBytes(summary.sizeBytes)}), SHA-256 verificado: ${summary.hasChecksums}`,
      );
      console.log(
        'Recuerda: el .env (con tus llaves de IA) NO entra al respaldo; guárdalo aparte si guarda llaves.',
      );
    });

  program
    .command('restore')
    .argument('<backup-id>', 'Id del respaldo (YYYYMMDDTHHMMSSZ)')
    .requiredOption('--yes', 'Confirma que se reemplazarán los datos actuales')
    .description('Restaura un respaldo (REEMPLAZA los datos actuales).')
    .action(async (backupId: string, options: { yes: boolean }) => {
      if (!options.yes) {
        console.error('Cancelado: se requiere --yes para restaurar.');
        process.exit(3);
      }
      console.log('Deteniendo la app, restaurando y re-arrancando ...');
      const result = await deps.restore.execute(backupId);
      console.log(
        `\nRespaldo ${result.restoredId} restaurado: ${result.restoredAt}`,
      );
    });

  program
    .command('reset-data')
    .description(
      'Borra los datos de usuario del producto (migraciones intactas).',
    )
    .requiredOption('--yes', 'Confirma el borrado')
    .option(
      '--no-keep-root',
      'Borra también el usuario ROOT (el seed lo recrea)',
    )
    .action(async (options: { yes: boolean; keepRoot: boolean }) => {
      if (!options.yes) {
        console.error('Cancelado: se requiere --yes para borrar datos.');
        process.exit(3);
      }
      const result = await deps.resetData.execute(options.keepRoot);
      console.log(
        `\nDatos borrados: ${result.resetAt} (ROOT conservado: ${result.keptRootUser})`,
      );
    });

  program
    .command('uninstall')
    .description(
      'Elimina contenedores del Kit y, opcionalmente, datos e imágenes.',
    )
    .requiredOption('--yes', 'Confirma la desinstalación')
    .option(
      '--purge-data',
      'Borra también volúmenes de datos y ~/.uxideoar-kit',
    )
    .option('--purge-images', 'Borra también las imágenes Docker descargadas')
    .action(
      async (options: {
        yes: boolean;
        purgeData?: boolean;
        purgeImages?: boolean;
      }) => {
        if (!options.yes) {
          console.error('Cancelado: se requiere --yes para desinstalar.');
          process.exit(3);
        }
        const result = await deps.uninstall.execute({
          purgeData: options.purgeData === true,
          purgeImages: options.purgeImages === true,
        });
        console.log(
          `\nDesinstalado: ${result.uninstalledAt} (datos purgados: ${result.purgedData}, imágenes purgadas: ${result.purgedImages})`,
        );
      },
    );

  program
    .command('config')
    .description('Muestra la configuración del Kit (sin secretos).')
    .action(async () => {
      const config = await deps.readConfig.execute();
      const stored = await readKitConfig();
      console.log(
        JSON.stringify(
          { ...config, activeProfiles: stored.activeProfiles },
          null,
          2,
        ),
      );
    });

  await program.parseAsync(process.argv);
};

/** `logs` en vivo: imprime líneas hasta Ctrl+C, matando el subproceso. */
const followLogs = async (
  docker: DockerCliPort,
  service: string | undefined,
  tail: number,
): Promise<void> => {
  const controller = new AbortController();
  process.on('SIGINT', () => controller.abort());
  const follow = await docker.composeFollow(
    ['logs', '-f', '--tail', String(tail), ...(service ? [service] : [])],
    {
      signal: controller.signal,
      onStdoutLine: line => console.log(line),
    },
  );
  await follow.done;
};

main().catch((error: unknown) => exitWithError(error));
