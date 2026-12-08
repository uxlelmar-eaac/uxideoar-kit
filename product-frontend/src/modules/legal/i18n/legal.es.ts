export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

export interface LegalDocument {
  title: string;
  updatedAt: string;
  intro: string;
  sections: readonly LegalSection[];
}

export const termsCopy: LegalDocument = {
  title: 'Términos de uso',
  updatedAt: '12 de noviembre de 2026',
  intro:
    'Uxideoar es una herramienta para crear videos a partir de un tema o un enlace. Al usarla aceptas estas condiciones.',
  sections: [
    {
      heading: 'Cuentas',
      paragraphs: [
        'El acceso es por invitación: el administrador crea tu cuenta. Eres responsable de guardar tu contraseña y de lo que se haga con tu sesión.',
      ],
    },
    {
      heading: 'Tus proveedores de IA',
      paragraphs: [
        'Uxideoar no incluye IA propia. Conectas tu llave de API o tu suscripción (Claude, ChatGPT, Grok, Gemini u otras) y cada generación se cobra en tu cuenta con ese proveedor.',
        'Al conectar una suscripción, debes cumplir los términos de ese proveedor. Algunos planes de consumo no permiten el uso automatizado o desde servidores de terceros; si tu plan no lo permite, usa una llave de API.',
      ],
    },
    {
      heading: 'Tu contenido',
      paragraphs: [
        'Los temas, textos, imágenes y videos que creas o subes son tuyos y eres responsable de ellos: necesitas los derechos sobre el material que subes y no debes publicar contenido ilegal, engañoso o que infrinja derechos de otros.',
        'Solo puedes clonar tu propia voz o la de una persona que te haya dado su permiso. Está prohibido usar una voz clonada para suplantar a alguien, engañar o difamar. Guardamos quién confirmó ese permiso y cuándo, y podemos cerrar la cuenta que lo incumpla.',
        'El contenido generado por IA puede contener errores. Revísalo antes de publicarlo.',
      ],
    },
    {
      heading: 'Narración',
      paragraphs: [
        'Las voces se generan con un servicio de texto a voz de terceros sin contrato de nivel de servicio. Puede dejar de funcionar o cambiar sin aviso.',
      ],
    },
    {
      heading: 'Disponibilidad y límites',
      paragraphs: [
        'El servicio se ofrece tal cual, sin garantía de disponibilidad. Hay límites de uso (renders en cola, duración, tamaño de archivos) para que el servidor sirva a todos.',
        'El administrador puede suspender cuentas que abusen del servicio o incumplan estos términos.',
      ],
    },
  ],
};

export const privacyCopy: LegalDocument = {
  title: 'Aviso de privacidad',
  updatedAt: '12 de noviembre de 2026',
  intro: 'Qué datos guarda Uxideoar, para qué y con quién se comparten.',
  sections: [
    {
      heading: 'Datos que guardamos',
      paragraphs: [
        'Tu nombre, correo y la contraseña cifrada con un hash; las llaves de API que conectas, cifradas en la base de datos; los proyectos, guiones, archivos que subes y los videos generados; y registros técnicos (fechas, errores) para mantener el servicio.',
        'Si conectas una suscripción, la sesión de ese agente queda guardada en el servidor, separada por usuario, para poder usarla al generar tus guiones.',
      ],
    },
    {
      heading: 'Con quién se comparten',
      paragraphs: [
        'Los temas, textos e indicaciones se envían al proveedor de IA que tú conectaste para redactar guiones o crear imágenes. Ese proveedor los trata según su propia política.',
        'El texto de la narración se envía al servicio de voz: el de Microsoft que usa la voz por defecto, o ElevenLabs si conectaste tu llave (también recibe los audios con los que clonas una voz). Si conectas Google, se usa su inicio de sesión para acceder a tu proyecto de Vertex AI.',
        'No vendemos tus datos ni los usamos para publicidad.',
      ],
    },
    {
      heading: 'Conservación y borrado',
      paragraphs: [
        'Los videos renderizados se borran a los 30 días. Puedes desconectar tus proveedores en cualquier momento; al hacerlo se elimina la llave o la sesión guardada.',
        'Puedes dar de baja tu cuenta desde tu perfil: se desactiva de inmediato y nadie puede volver a entrar con ella. Para borrar de forma definitiva tus datos y tus archivos, o para pedir una copia de ellos, escribe al administrador de esta instancia.',
      ],
    },
  ],
};
