/**
 * Spanish UI copy for the scene timeline / live monitor (R-22).
 */
export const sceneStoryboardCopy = {
  title: 'Vista previa de escenas',
  empty: 'Añade texto a las escenas para ver la línea de tiempo.',
  play: 'Reproducir',
  pause: 'Pausar',
  scrub: 'Recorrer el tiempo',
  sceneCell: (index: number) => `Escena ${index + 1}`,
  goTo: (index: number) => `Ir a la escena ${index + 1}`,
  clock: (current: string, total: string) => `${current} / ${total}`,
  liveMonitor: 'Monitor de la escena en curso',
  referToChat: (index: number) => `Pedir cambio de la escena ${index + 1}`,
  referHint: 'Pedir cambio',
} as const;
