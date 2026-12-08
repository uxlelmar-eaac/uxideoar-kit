import type { StyleCard } from './style-card';

/**
 * Built-in thematic cards. Format (aspect) stays independent via formatId;
 * each card owns skill + stages + script defaults.
 */
export const BUILTIN_STYLE_CARDS: readonly StyleCard[] = [
  {
    id: 'noticiero',
    title: 'Noticiero',
    description:
      'Tu noticiero para TikTok o YouTube: le das un tema o un enlace, te escribe el guion, narras y arma el episodio o un short.',
    skill: 'noticiero',
    icon: 'noticiero',
    voice: { ownLabel: 'edge-tts voice' },
    defaults: {
      preferredFormatId: 'tiktok',
      defaultTone: 'directo',
      defaultLookId: 'barra',
      voiceRecommended: true,
      templateHint: 'vertical-reel',
      defaultSceneKinds: ['motion-graphics', 'diagram', 'avatar', 'still'],
    },
    scriptSystemExtra:
      'Estilo noticiero seco (tipo El Diff): lead en la primera frase, ' +
      'hechos concretos, sin adornos, cierre con sello o despedida breve.',
    stages: [
      { name: 'Sources', readyKey: 'research.md', phase: 'idea' },
      {
        name: 'Script',
        readyKey: 'script.md',
        phase: 'script',
        copyable: true,
      },
      {
        name: 'Voice',
        readyKey: 'narration.wav',
        phase: 'sound',
        waitHint: 'Upload narration or let edge-tts synthesize it.',
      },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
      { name: 'Cover', readyKey: 'cover.png', phase: 'delivery' },
    ],
  },
  {
    id: 'explicativo',
    title: 'Explicativo',
    description:
      'Explica cualquier tema con claridad: guion didáctico, texto legible y voz que acompaña el razonamiento.',
    skill: 'explicativo',
    icon: 'pizarra',
    voice: { ownLabel: 'edge-tts voice' },
    defaults: {
      preferredFormatId: 'youtube',
      defaultTone: 'didactico',
      defaultLookId: 'plano',
      voiceRecommended: true,
      templateHint: 'explainer-horizontal',
      defaultSceneKinds: ['motion-graphics', 'whiteboard', 'diagram', 'still'],
    },
    scriptSystemExtra:
      'Estilo explicativo: una idea por párrafo, ejemplo cotidiano, ' +
      'sin jerga; el espectador debe poder repetir el concepto al terminar.',
    stages: [
      { name: 'Research', readyKey: 'research.md', phase: 'idea' },
      {
        name: 'Script',
        readyKey: 'script.md',
        phase: 'script',
        copyable: true,
      },
      {
        name: 'Voice',
        readyKey: 'narration.wav',
        phase: 'sound',
        waitHint: 'Record the script or use voice synthesis.',
      },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
      { name: 'Cover', readyKey: 'cover.png', phase: 'delivery' },
    ],
  },
  {
    id: 'reel',
    title: 'Reel',
    description:
      'Un reel corto y cercano: gancho rápido, pasos o gag, y cierre listo para redes.',
    skill: 'reel',
    icon: 'risa',
    voice: { ownLabel: 'edge-tts voice' },
    batch: { prefix: 'reel-' },
    defaults: {
      preferredFormatId: 'tiktok',
      defaultTone: 'cercano',
      defaultLookId: 'calido',
      voiceRecommended: true,
      templateHint: 'vertical-reel',
      defaultSceneKinds: ['motion-graphics', 'cartoon', 'ai-video'],
    },
    scriptSystemExtra:
      'Estilo reel: gancho en la primera línea, ritmo rápido, ' +
      'pasos o gag físico breve, CTA final en una frase.',
    stages: [
      { name: 'Brief', readyKey: 'brief.md', phase: 'idea' },
      { name: 'Script', readyKey: 'script.md', phase: 'script' },
      { name: 'Voice', readyKey: 'narration.wav', phase: 'sound' },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
      { name: 'Cover', readyKey: 'cover.png', phase: 'delivery' },
    ],
  },
  {
    id: 'documental',
    title: 'Documental',
    description:
      'Pieza con tono de documental: frases pausadas y material visual; por defecto sin narración sintética.',
    skill: 'documental',
    icon: 'claqueta',
    voice: false,
    defaults: {
      preferredFormatId: 'youtube',
      defaultTone: 'cercano',
      defaultLookId: 'mono',
      voiceRecommended: false,
      templateHint: 'explainer-horizontal',
      defaultSceneKinds: ['ai-video', 'still'],
    },
    scriptSystemExtra:
      'Estilo documental: frases pausadas, observación, sin clickbait; ' +
      'el plan describe tomas y material visual, no un monólogo publicitario.',
    stages: [
      { name: 'Plan', readyKey: 'plan.md', phase: 'script' },
      {
        name: 'Camera or voice',
        readyKey: 'narration.wav',
        phase: 'sound',
        waitHint: 'Upload your camera recording or narration audio.',
      },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
    ],
  },
  {
    id: 'cita',
    title: 'Cita',
    description:
      'Una idea corta en formato cuadrado: tipografía grande, sin narración por defecto.',
    skill: 'cita',
    icon: 'foco',
    voice: false,
    defaults: {
      preferredFormatId: 'facebook',
      defaultTone: 'directo',
      defaultLookId: 'fijo',
      voiceRecommended: false,
      templateHint: 'quote-card',
      defaultSceneKinds: ['motion-graphics'],
    },
    scriptSystemExtra:
      'Estilo cita: una sola idea memorable, máximo dos frases cortas, ' +
      'sin introducción ni despedida.',
    stages: [
      {
        name: 'Text',
        readyKey: 'script.md',
        phase: 'script',
        copyable: true,
      },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
    ],
  },
  {
    id: 'animado-3d',
    title: 'Estilo Pixar',
    description:
      'Video animado en 3D con look de película familiar: personajes entrañables, luz cálida y un guion de gancho a llamado a la acción, ideal para anuncios y redes.',
    skill: 'animado-3d',
    icon: 'animacion',
    voice: { ownLabel: 'edge-tts voice' },
    defaults: {
      preferredFormatId: 'tiktok',
      defaultTone: 'cercano',
      defaultLookId: 'calido',
      voiceRecommended: true,
      templateHint: 'vertical-reel',
      defaultVisualStyleId: 'animated-3d',
      defaultSceneKinds: ['ai-video', 'motion-graphics', 'still'],
    },
    scriptSystemExtra:
      'Estilo animado 3D de respuesta directa: gancho declarativo en la primera ' +
      'frase (nunca pregunta; con cifra concreta si la hay), agitación del dolor, ' +
      'solución (el héroe llega con un diferenciador), prueba y CTA en una frase. ' +
      'Una idea por escena, 8 a 10 segundos de voz cada una; narrador cálido de ' +
      'cuento que cuenta y no vende; lo debe entender un niño de 5 años. Describe ' +
      'qué hacen los personajes (el producto, el problema) en cada escena.',
    stages: [
      { name: 'Brief', readyKey: 'brief.md', phase: 'idea' },
      {
        name: 'Script',
        readyKey: 'script.md',
        phase: 'script',
        copyable: true,
      },
      {
        name: 'Voice',
        readyKey: 'narration.wav',
        phase: 'sound',
        waitHint: 'Upload a warm storyteller narration or use edge-tts.',
      },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
      { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
      { name: 'Cover', readyKey: 'cover.png', phase: 'delivery' },
    ],
  },
  {
    id: 'nuevo-estilo',
    title: 'Nuevo estilo',
    description:
      'Cuéntale el video que quieres hacer, o pásale ejemplos, y Uxideoar arma tu propio estilo con su card, listo para usarlo como los demás.',
    skill: 'crear-estilo',
    icon: 'mas',
    defaults: {
      preferredFormatId: 'youtube',
      defaultTone: 'didactico',
      defaultLookId: 'plano',
      voiceRecommended: true,
    },
    scriptSystemExtra:
      'Estás diseñando un estilo de video nuevo: pregunta solo lo necesario ' +
      'y produce una card con etapas y un playbook reutilizable.',
  },
];

export const getBuiltinCard = (id: string): StyleCard | undefined =>
  BUILTIN_STYLE_CARDS.find((card) => card.id === id);

export const DEFAULT_STYLE_CARD_ID = 'explicativo';
