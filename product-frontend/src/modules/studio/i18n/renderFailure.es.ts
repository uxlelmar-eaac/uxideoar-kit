/** Spanish explanations for render failures. Keys match `renderFailureKind`. */
export const renderFailureCopy = {
  interrupted:
    'El render se interrumpió porque el servidor se reinició o dejó de responder. Reintenta: lo ya generado se reutiliza.',
  voice:
    'No se pudo generar la voz: el servicio de narración no respondió. Reintenta en unos minutos o usa una narración de tu biblioteca.',
  timeout: 'El render tardó demasiado y se detuvo. Reintenta o prueba con un guion más corto.',
  missingFile:
    'Falta un archivo que usaba el video (una imagen o la música). Revisa las escenas y reintenta.',
  disk: 'El servidor se quedó sin espacio para renderizar. Avisa al administrador.',
  engine: 'El montaje del video falló en el servidor. Reintenta; si se repite, avisa al administrador.',
  unknown: 'El render falló sin motivo registrado. Reintenta; si se repite, avisa al administrador.',
  detail: 'Detalle técnico',
  retry: 'Reintentar',
  retryBusy: 'Reintentando…',
  retryFailed: 'No se pudo reintentar',
} as const;

/** Floating render activity shown in every section of the app panel. */
export const renderActivityCopy = {
  regionLabel: 'Renders en curso',
  summary: (count: number, percent: number): string =>
    `Renderizando ${count} ${count === 1 ? 'video' : 'videos'} · ${percent} %`,
  queuedSummary: (count: number): string => `${count} ${count === 1 ? 'render' : 'renders'} en cola`,
  expand: 'Ver renders en curso',
  collapse: 'Ocultar renders en curso',
  open: 'Abrir',
  untitled: 'Video sin título',
  succeeded: 'Tu video terminó de renderizarse.',
  failed: 'Un render falló. Ábrelo para reintentar.',
  view: 'Ver',
  stages: {
    queued: 'En cola',
    voice: 'Generando la voz',
    frames: 'Montando escenas',
    finishing: 'Acabado',
    muxing: 'Empaquetando',
    done: 'Hecho',
  } as Readonly<Record<string, string>>,
} as const;
