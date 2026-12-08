# Tipos de escena

Cada escena de `scenes.json` puede llevar `kind` y `spec`. Con el modo de animación **Rica**, cada tipo se dibuja como un clip animado de verdad. Si el motor de un tipo no está disponible, la escena cae al siguiente motor y, al final, a la imagen fija con movimiento de cámara. Funciona igual en vertical y en horizontal.

| `kind` | Qué se ve | `spec` |
|---|---|---|
| `still` | Imagen fija con movimiento de cámara | — |
| `motion-graphics` | Titular, viñetas, cifra grande, cita o rótulo animados | `layout` (`title`, `bullets`, `stat`, `quote`, `lower-third`), `headline`, `bullets`, `stat {value,label}`, `accent` |
| `whiteboard` | Pizarra que se dibuja a mano | `headline`, `icons` (hasta 4), `handwriting` |
| `cartoon` | Personaje 2D que habla con la voz (sincronía de labios) | `character`, `mood`, `action`, `setting`, `props`, `speech` |
| `diagram` | Gráfica, flujo, línea de tiempo o fórmula animada | `chart` (`bars`, `line`, `pie`, `flow`, `timeline`, `formula`, `compare`), `title`, `labels`, `values`, `steps`, `formula`, `unit` |
| `ai-video` | Clip generado por IA (worker GPU o tu llave) | `prompt`, `style` |
| `avatar` | Presentador que habla con la voz | `presenter` (`stylized`, `portrait`), `portraitAssetId`, `character` |

## Reglas del planificador

Si una escena no tiene `kind`, el estudio le asigna uno según su texto, usando solo los tipos que permite el estilo (`defaultSceneKinds`):

1. Dos o más cifras: `diagram` de barras con esas cifras.
2. Una sola cifra: `motion-graphics` con la cifra grande.
3. Una cita entre comillas: `cartoon` que la dice, o `motion-graphics` en formato cita.
4. Una enumeración (tres partes o «primero… segundo…»): `motion-graphics` con viñetas.
5. La primera escena: `motion-graphics` de título.
6. El resto alterna entre `whiteboard`, `cartoon`, `ai-video` y `avatar` (los que permita el estilo), o queda como `still`.

Lo que el usuario elige a mano nunca se reemplaza.

## Al escribir el guion

- Una idea por escena. Si hay cifras, escríbelas con número (`45 %`, `3 pasos`) para que salgan en la gráfica.
- Si quieres que un personaje diga algo, ponlo entre comillas.
- Para enumerar, separa con comas o usa «primero, segundo, por último».
