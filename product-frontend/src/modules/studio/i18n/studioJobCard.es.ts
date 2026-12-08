/**
 * Spanish UI copy for StudioJobCard (R-22: user text lives under i18n/).
 * Keys stay English ASCII; values are locale strings.
 */
export const studioJobCardCopy = {
  statusQueued: 'En cola…',
  statusRunning: 'Renderizando…',
  statusSucceeded: 'Listo',
  statusFailed: 'Falló',
  statusCancelled: 'Cancelado',
  statusLoading: 'Consultando…',
  progressInEtapasHint: 'El avance del render está en Etapas → Video.',
  deliveryTitle: 'Video terminado',
  coverAlt: 'Portada del video',
  downloadVideo: 'Descargar',
  openVideo: 'Abrir',
  downloadSubtitles: 'Descargar subtítulos',
  changePrompt: '¿Algún cambio?',
  changeBusyHint: 'El agente está trabajando: cuando termine, puedes pedir otro.',
  changeShorter: 'Hazlo más corto',
  changeMusic: 'Cambia la música',
  changeVersion: 'Haz otra versión',
  changePace: 'Dale más ritmo',
  changeEnding: 'Cambia el final',
  cancelJob: 'Cancelar render',
  cancelBusy: 'Cancelando…',
} as const;

/** Chat payloads that match backend `parseChangeIntent` keywords. */
export const studioDeliveryChangeRequests = {
  shorter:
    'Hazlo más corto: quita lo que sobra y deja lo esencial, sin perder el gancho ni el cierre.',
  changeMusic:
    'Cambia la música por otra distinta que le vaya al video, y ajusta los efectos de sonido a ella.',
  anotherVersion: 'Haz otra versión',
  morePace: 'Dale más ritmo: escenas más cortas y un ritmo más rápido.',
  changeEnding: 'Cambia el final por un cierre distinto.',
} as const;
