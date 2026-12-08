import { isKitError } from '../common/domain/kit-errors';
import { productAppUrl } from '../common/domain/product-app-url';
import { RunDoctorUseCase } from '../modules/doctor/application/run-doctor.use-case';
import type { DoctorReportDto, StackStatusDto } from './types';

/** Impresión de resultados del CLI en español y manejo de códigos de salida. */

export const printDoctor = (report: DoctorReportDto): void => {
  const icon: Record<string, string> = {
    ok: '[OK]      ',
    warning: '[AVISO]   ',
    error: '[ERROR]   ',
    off: '[APAGADO] ',
  };
  console.log('\nDiagnóstico del equipo:\n');
  for (const check of report.checks) {
    console.log(`${icon[check.status] ?? '[?]'} ${check.label}`);
    console.log(`         ${check.detail}`);
    if (check.remediation) console.log(`         -> ${check.remediation}`);
  }
  console.log(
    report.ready
      ? '\nTodo listo: el equipo cumple los prerequisitos.'
      : '\nFaltan prerequisitos requeridos; corrige los errores en rojo.',
  );
};

export const printStatus = (status: StackStatusDto): void => {
  console.log(`\nEstado del stack: ${status.running ? 'ACTIVO' : 'DETENIDO'}`);
  console.log(`App (entrada)   : ${productAppUrl(status.uiUrl)}`);
  console.log(`UI base         : ${status.uiUrl}`);
  for (const container of status.containers) {
    const health = container.health ? ` (${container.health})` : '';
    console.log(`  - ${container.name}: ${container.state}${health}`);
  }
  if (status.activeProfiles.length > 0) {
    console.log(`Perfiles activos: ${status.activeProfiles.join(', ')}`);
  }
};

/** Sale con el código mapeado del KitError; en CLI se usa tras imprimir. */
export const exitWithError = (error: unknown): never => {
  if (isKitError(error)) {
    console.error(`\nError: ${error.message}`);
    process.exit(error.exitCode);
  }
  console.error(
    `\nError inesperado: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
};

/** Decorador de la app de comandos: reporta la doctor command si falla. */
export const doctorExitCode = async (
  runDoctor: RunDoctorUseCase,
): Promise<number> => {
  const report = await runDoctor.execute();
  return report.ready ? 0 : 2;
};
