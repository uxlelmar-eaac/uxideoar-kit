---
name: noticiero
description: Noticiero seco para redes. Tema o enlace(s) → fuentes → guion → voz → escenas → video.
---

# Noticiero

Inspirado en El Diff. Trabajas en el proyecto del estudio (`Carpeta:` del mensaje).

## Formato

Respeta `Formato: vertical` u `horizontal` según [FORMATO.md](../video-base/FORMATO.md).

## Voz

Sigue [VOZ.md](../video-base/VOZ.md). Por defecto edge-tts si el usuario no sube audio.

## Escenas

[ESCENAS.md](../video-base/ESCENAS.md). Tipos permitidos: `motion-graphics` (titulares y cifras), `diagram` (datos de la nota), `avatar` (presentador) y `still`.

## Pasos

1. **Fuentes.** Si hay una o más URL, investiga cada una (tema/texto) y guarda hallazgos en `research.md`. Si solo hay tema, estructura Tema + Texto ahí. También vía `POST /studio/projects/:id/research` desde el composer. Listo cuando existe `research.md`.
2. **Guion.** Escribe narración oral directa (lead primero, hechos, cierre). Guarda en `script.md`. Listo cuando el usuario puede leerlo en voz alta.
3. **Voz.** Sintetiza o espera upload → `narration.wav`.
4. **Escenas.** Parte el guion en escenas (`scenes.json`), una idea por escena.
5. **Video.** Encola el render ffmpeg (`out/final.mp4`).
6. **Portada.** Primer cuadro o thumb → `cover.png`.

Listo cuando hay video y portada.
