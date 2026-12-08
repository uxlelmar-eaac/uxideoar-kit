import { ApiError } from '@/common/api/ApiError';

/**
 * Spanish UI copy for AI connections (R-22: user text lives under i18n/).
 * Keys stay English ASCII; values are locale strings.
 */
export const aiConnectionsCopy = {
  eyebrow: 'Conexiones',
  title: 'Proveedores de IA',
  subtitle: 'Conecta tus llaves. El color del marco dice para qué sirve cada una.',
  moduleOff:
    'El módulo «Conexiones de IA» está apagado para tu usuario. Pídele a root que lo active en Permisos.',
  catalogError: (detail: string) => `No se pudo leer el catálogo: ${detail}`,
  loading: 'Cargando proveedores…',
  scriptChosen: (name: string) => `El estudio redacta con ${name}.`,
  roles: {
    title: 'Listo para crear',
    scripts: 'Guiones',
    images: 'Imágenes',
    automatic: 'automática',
    scriptsMissing: 'Falta una llave de texto',
    imagesMissing: 'Falta una llave de imagen',
    minimum:
      'Lo mínimo: una llave de Gemini u OpenAI, o tu plan de ChatGPT, SuperGrok o Antigravity, cubre guion e imágenes.',
    backToStudio: 'Volver al estudio',
  },
  capabilities: {
    legendLabel: 'Filtrar por uso',
    all: 'Todas',
    names: {
      text: 'Texto',
      image: 'Imagen',
      video: 'Video',
      audio: 'Voz y música',
      search: 'Búsqueda web',
    },
    cardLabel: 'Sirve para',
  },
  capabilityGroups: {
    visual: { title: 'Imagen y video', hint: 'También escriben guiones.' },
    text: { title: 'Texto', hint: 'Redactan tus guiones.' },
    audio: { title: 'Voz y música', hint: 'Narración, voces clonadas y música.' },
    search: { title: 'Búsqueda web', hint: 'Fuentes para el taller de Investigación.' },
  },
  subscriptions: {
    title: 'Con tu suscripción',
    hint: 'Usa el plan que ya pagas. ChatGPT, SuperGrok y Antigravity también cubren imágenes; Claude solo texto.',
  },
  howToGetKey: 'Cómo conseguirla',
  builtIn: {
    title: 'Incluidos en Uxideoar',
    hint: 'Corren en nuestro servidor. No necesitan llave.',
    state: { on: 'Activo', off: 'Apagado', unknown: 'Sin datos' },
    engines: {
      gpu: { name: 'GPU de Uxideoar', models: 'Wan 2.2 para clips y FLUX.1 para avatares.' },
      'voice-clone': { name: 'Clonación de voz', models: 'Chatterbox, con tu propia grabación.' },
      'free-search': { name: 'Búsqueda libre', models: 'DuckDuckGo y Wikipedia.' },
    },
  },
  statusOk: 'Conectada',
  statusInvalid: 'No funciona',
  statusUnverified: 'Sin probar',
  statusOff: 'Sin conectar',
  slotIgnored: 'La elegiste, pero el estudio la omite porque la última prueba falló.',
  useForScripts: 'Usar para guiones',
  roleScripts: 'Guiones',
  roleScriptsAutomatic: 'Guiones · automática',
  roleImages: 'Imágenes',
  verify: 'Probar',
  verifying: 'Probando…',
  disconnect: 'Desconectar',
  connect: 'Conectar',
  connecting: 'Guardando…',
  getKey: 'Abrir consola',
  statusPendingProject: 'Falta proyecto',
  signIn: (name: string) => `Iniciar sesión con ${name}`,
  signingIn: 'Abriendo Google…',
  oauthUnavailable: 'El servidor todavía no tiene configurado este inicio de sesión.',
  oauthAccount: (email: string) => `Sesión iniciada como ${email}.`,
  oauthConnected: 'Sesión iniciada. Elige el proyecto que pagará el consumo.',
  projectLabel: 'Proyecto de Google Cloud',
  projectPlaceholder: 'Elige un proyecto',
  projectsLoading: 'Leyendo tus proyectos…',
  projectsEmpty: 'Tu cuenta no tiene proyectos activos. Crea uno en Google Cloud.',
  locationLabel: 'Región',
  saveProject: 'Usar este proyecto',
  changeProject: 'Cambiar proyecto',
  projectSaved: 'Proyecto guardado. Probando la conexión…',
  openDocs: 'Ver documentación',
  subscriptionRisk: {
    title: 'Riesgo:',
    byProvider: {
      'claude-subscription': 'Anthropic puede limitar tu plan si lo usas fuera de sus apps.',
      'chatgpt-subscription': 'OpenAI puede suspender tu cuenta si la sesión vive en un servidor ajeno.',
      'grok-subscription': 'xAI prohíbe el acceso con bots y puede suspender tu cuenta.',
      'antigravity-subscription': 'Google puede suspender tu cuenta si entras con software de terceros.',
    } as Record<string, string>,
    fallback: 'El proveedor podría suspender tu cuenta.',
    recommendation: 'Lo seguro es una llave de API.',
    acknowledge: 'Acepto el riesgo',
  },
  subscription: {
    signIn: (brand: string) => `Iniciar sesión con ${brand}`,
    opening: 'Abriendo…',
    downloading: (agent: string, size: string | null) =>
      `Preparando ${agent}${size ? ` (${size})` : ''}. Solo la primera vez; tarda unos minutos.`,
    starting: 'Preparando el inicio de sesión…',
    waiting: 'Esperando a que autorices en el navegador…',
    openPage: (brand: string) => `Abrir la página de ${brand}`,
    confirmCode: 'Confirma este código en la página:',
    pasteLabel: (brand: string) => `Cuando ${brand} te muestre un código, pégalo aquí`,
    pastePlaceholder: 'Código de autorización',
    pasteSubmit: 'Listo',
    checkingCode: 'Comprobando el código…',
    cancel: 'Cancelar',
    account: (who: string | null, plan: string | null) =>
      [who ?? 'Cuenta conectada', plan ? `Plan ${plan.charAt(0).toUpperCase()}${plan.slice(1)}` : null]
        .filter(Boolean)
        .join(' · '),
    usage: 'Ver tu uso',
    signOut: 'Cerrar sesión',
    unreachable: 'No se pudo consultar la suscripción.',
    retry: 'Reintentar',
    limit: (name: string, used: number) => `${name}: ${Math.round(used)} %`,
    resets: (when: string) => `se renueva ${when}`,
    agents: {
      'claude-code': 'Claude Code',
      codex: 'Codex',
      'grok-build': 'Grok Build',
      antigravity: 'Antigravity',
    } as Record<string, string>,
  },
  keyPlaceholder: (prefix: string | null) => (prefix ? `Llave (${prefix}…)` : 'Llave de API'),
  keyRequired: 'Escribe la llave primero.',
  localServerUrl: 'Dirección del servidor',
  localServerUrlHint: (fallback: string | null) =>
    `Ollama, LM Studio o llama.cpp con API compatible con OpenAI, visto desde el servidor de Uxideoar. Vacío: ${fallback ?? 'la de fábrica'}.`,
  localModel: 'Modelo',
  localModelHint: (fallback: string | null) => `Nombre del modelo en ese servidor. Vacío: ${fallback ?? 'el de fábrica'}.`,
  savedHint: 'Guardada. Pulsa «Probar» para confirmar que responde.',
  forgot: 'Conexión olvidada.',
  saveFailed: 'No se pudo guardar la llave.',
  verifyFailed: 'No se pudo probar la conexión.',
  disconnectFailed: 'No se pudo desconectar.',
  slotFailed: 'No se pudo cambiar el slot de guiones.',
  errors: {
    ai_connection_required: 'Conecta un proveedor en Conexiones de IA para que el estudio pueda redactar.',
    oauth_cancelled: 'Cancelaste el inicio de sesión.',
    oauth_state_invalid: 'El inicio de sesión caducó. Inténtalo de nuevo.',
    oauth_no_refresh_token:
      'Google no entregó un acceso permanente. Quita Uxideoar en myaccount.google.com/permissions e inténtalo de nuevo.',
    oauth_exchange_failed: 'Google no aceptó el inicio de sesión. Inténtalo de nuevo.',
    oauth_revoked: 'Google cerró la sesión. Vuelve a iniciar sesión.',
    oauth_sign_in_required: 'Primero inicia sesión con Google.',
    oauth_projects_failed: 'No se pudieron leer tus proyectos de Google Cloud.',
    project_invalid: 'Elige un proyecto de Google Cloud válido.',
    location_invalid: 'La región elegida no está disponible.',
    generic: 'No se pudo completar la acción.',
  },
} as const;

export function aiProviderLabel(provider: { name: string }): string {
  return provider.name;
}

export function aiProviderDescription(provider: { description: string }): string {
  return provider.description;
}

export function aiServerText(text: string): string {
  const known = aiConnectionsCopy.errors[text as keyof typeof aiConnectionsCopy.errors];
  return known ?? text;
}

export function aiFailureText(error: unknown, fallback: string): string {
  if (error instanceof ApiError && isCodeDetails(error.details)) {
    const known = aiConnectionsCopy.errors[error.details.code as keyof typeof aiConnectionsCopy.errors];
    if (known) return known;
  }
  if (error instanceof Error && error.message) return aiServerText(error.message);
  return fallback;
}

function isCodeDetails(details: unknown): details is { code: string } {
  return (
    typeof details === 'object' &&
    details !== null &&
    'code' in details &&
    typeof details.code === 'string'
  );
}
