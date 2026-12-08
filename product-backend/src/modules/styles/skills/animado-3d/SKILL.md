---
name: animado-3d
description: Video animado 3D con look de película familiar (estilo Pixar). Brief → guion de respuesta directa → voz de narrador cálido → escenas 3D → video.
---

# Estilo Pixar (animado 3D)

Video o anuncio animado en 3D con el look de una película familiar: personajes redondeados y entrañables, ojos grandes, luz cálida. Trabajas en el proyecto del estudio (`Carpeta:` del mensaje). El estilo visual por defecto es `animated-3d`: cada imagen de escena y cada clip de IA lo heredan.

**Regla de marcas:** en los prompts que van a los modelos de imagen o video nunca nombres estudios ni películas (Pixar, Disney…): los proveedores los rechazan o los reescriben. Describe el look: `stylized 3D animated feature film look`, `appealing rounded characters`, `warm cinematic lighting`. Los prompts de imagen y animación van siempre en inglés; guion y voz, en el idioma del usuario.

## Formato

Preferido vertical 9:16 (TikTok, Reels, Shorts); también horizontal ([FORMATO.md](../video-base/FORMATO.md)).

## Voz

Por defecto edge-tts ([VOZ.md](../video-base/VOZ.md)). Narrador cálido de cuento, energía de apertura de película: contar, no vender. Ritmo medio con pausas en los momentos emocionales; velocidad 1.1x. La voz es una sola pista continua para todo el video.

Música de fondo sugerida: orquestal juguetona, piano alegre y cuerdas cálidas, que crece de curiosa a esperanzadora sin tapar la voz.

## Variantes de formato

Elige una en el brief (por defecto **B**):

- **A — Personajes que hablan:** el problema, los síntomas y el producto-héroe son personajes. Patrón: el villano presenta el problema → los síntomas lo agravan → el héroe llega como solución. Un solo personaje habla por escena; los demás, boca cerrada y escuchando.
- **B — Narrador:** una sola voz lleva el guion y los personajes reaccionan en silencio. Ideal para explicar un mecanismo paso a paso.
- **C — Híbrido:** escenas animadas intercaladas con metraje real del producto (sube tus clips como escenas).
- **D — Seguimiento de personaje:** un solo personaje es el sujeto de todo el video (su cuerpo, su viaje, antes y después); no habla.

Los clips de IA no hacen lip-sync: la voz se monta encima, así que los personajes actúan con gestos, ojos y cuerpo, con la boca cerrada.

## Escenas

[ESCENAS.md](../video-base/ESCENAS.md). Tipos permitidos: `ai-video` (escenas 3D animadas), `motion-graphics` (gancho, cifras de prueba y CTA) y `still`. No uses `cartoon`: es 2D y rompe el look.

- **P1 fija el mundo:** la primera escena define paleta, luz y aspecto de los personajes; las demás repiten personajes idénticos y la misma paleta cálida.
- Plantillas útiles para el `imagePrompt` (en inglés): toma héroe del producto en un estudio blanco limpio con personajes miniatura interactuando; metáfora visual del problema con colores cálidos algo apagados; corte transversal del mecanismo con partículas brillantes; transformación final con luz cálida brillante y colores vivos.
- El producto debe verse como un objeto de película animada: suave y redondeado. Un héroe por cuadro; en vertical no satures el cuadro de personajes.
- Para el `action` de un clip, máximo 2 o 3 movimientos: villano nervioso (tiembla, se inquieta, mira a todos lados), héroe calmado (postura firme, brillo cálido que pulsa), revelación (la luz dorada se intensifica y los demás miran al producto).

## Guion

Respuesta directa: **gancho → agitación → solución → prueba → CTA**.

- En `brief.md`: producto o tema, personaje "casteable", cliente con su dolor en sus palabras, variante elegida y **5 variaciones de gancho** (declarativas, nunca preguntas, con cifras concretas cuando se pueda).
- En `script.md`: una idea por escena, 8 a 10 segundos de voz como máximo por escena. Si un niño de 5 años no lo entiende, reescríbelo.
- Duración: 60 s por defecto (15 a 19 escenas); versión corta de 30 s (8 a 10 escenas).
- Reencuadra el problema en el gancho, el héroe llega con UN diferenciador numérico y la prueba es hiperespecífica. CTA de fricción baja.

## Pasos

1. **Brief.** Producto, cliente, variante y 5 ganchos → `brief.md`.
2. **Guion.** Tabla mental voz | visual, escena por escena → `script.md`.
3. **Voz.** Narrador cálido → `narration.wav`.
4. **Escenas.** Una por idea, estilo `animated-3d` → `scenes.json`.
5. **Video.** Cortes rápidos (el look 3D aguanta ritmo ágil), transiciones suaves solo donde el guion respira, sin cuadros muertos al final de cada clip → `out/final.mp4`.
6. **Portada.** Cuadro limpio con el héroe y sin texto → `cover.png`.

Listo cuando hay video y portada.
