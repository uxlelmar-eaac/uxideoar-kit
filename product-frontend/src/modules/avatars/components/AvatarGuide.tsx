import styles from '../styles/AvatarOverlay.module.css';

const GUIDES = {
  anchor: {
    title: 'Qué hace un buen ancla',
    tips: [
      'De frente, en busto, con la cara completa y los ojos a la vista: todas las tomas copian su escala y su línea de ojos.',
      'Boca cerrada y expresión neutra: las seis bocas y los gestos salen de ahí.',
      'Fondo liso de un solo color, sin marco, sombra ni texto, para que el recorte quede limpio.',
      'Ropa y peinado que quieras en todo el set: cambiarlos después rompe el parecido.',
      'Si usas fotos, que sean tuyas o con permiso, nítidas y con buena luz.',
    ],
  },
  segments: {
    title: 'Cómo armar los tramos',
    tips: [
      'Sin tramos el avatar habla todo el video: las bocas siguen la voz y parpadea solo.',
      'Usa «Toma» para un gesto fijo (sonrisa, saludo) en un momento clave, de 1 a 3 segundos.',
      'Varias tomas en un tramo hacen una secuencia: 0,3 a 0,5 s por toma se ve como stop motion.',
      'Un tramo «Hablar» con ángulo 3/4 da variedad en videos largos.',
      'Revisa con la vista previa antes de aplicar: aplicar tarda segundos y siempre puedes quitar la capa.',
    ],
  },
};

/** Short in-app guide (AV-7.4): the anchor in the studio, the segments in the Video tool. */
export function AvatarGuide({ topic }: { topic: keyof typeof GUIDES }) {
  const guide = GUIDES[topic];
  return (
    <details className={styles.guide}>
      <summary>{guide.title}</summary>
      <ul>
        {guide.tips.map(tip => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </details>
  );
}
