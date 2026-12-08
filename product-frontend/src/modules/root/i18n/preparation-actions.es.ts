/** Copy of the install buttons and engine switches on «Preparación». */
import type { InstallBlockedReason } from '../hooks/useRootPreparation';

export const preparationActionsCopy = {
  install: 'Instalar',
  create: 'Crear',
  apply: 'Aplicar',
  start: 'Levantar',
  installing: 'Instalando…',
  retry: 'Reintentar',
  how: 'Cómo',
  hide: 'Ocultar',
  on: 'Activo',
  off: 'Apagado',
  switchedOff: 'Apagado',
  switchHint: 'Apágalo sin tocar el .env; la app deja de usarlo al instante.',
  lockedHint: 'Obligatorio: no se puede apagar.',
  jobDone: 'Listo. Revisado de nuevo.',
  jobFailed: 'Falló. Revisa la salida o usa el comando manual.',
  sidecarAfterStart: 'Después define su *_URL y token en el .env del backend y reinícialo.',
  platform: 'Servidor',
  noElevation: 'Sin sudo sin contraseña: los paquetes del sistema se instalan a mano.',
  blocked: {
    'no-package-manager': 'No hay un gestor de paquetes conocido en este servidor.',
    'needs-sudo': 'Necesita sudo con contraseña: copia el comando.',
    'needs-docker': 'Necesita Docker o Podman con compose junto al backend.',
    'needs-env-file': 'Falta un archivo .env (o .env.development) en el backend.',
    'needs-nvidia': 'Necesita una GPU NVIDIA con su driver (nvidia-smi).',
    'needs-python': 'Instala primero Python 3.',
    'needs-database': 'Primero conecta PostgreSQL.',
    'manual-only': 'Se configura a mano.',
  } satisfies Record<InstallBlockedReason, string>,
};

/** Button verb by check kind: folders are created, engines started… */
export const installVerbOf = (checkId: string): string => {
  if (checkId.startsWith('dir:')) return preparationActionsCopy.create;
  if (checkId === 'migrations') return preparationActionsCopy.apply;
  if (checkId.startsWith('sidecar:')) return preparationActionsCopy.start;
  return preparationActionsCopy.install;
};
