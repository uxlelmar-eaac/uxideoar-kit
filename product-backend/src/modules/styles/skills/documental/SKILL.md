---
name: documental
description: Documental pausado. Plan → voz/cámara del usuario → escenas → video.
---

# Documental

## Formato

Soporta **vertical** y **horizontal** ([FORMATO.md](../video-base/FORMATO.md)).

## Voz

`voz: false` en la card: no elijas síntesis por defecto. El usuario sube cámara o narración ([VOZ.md](../video-base/VOZ.md)).

## Escenas

[ESCENAS.md](../video-base/ESCENAS.md). Tipos permitidos: `ai-video` (tomas generadas, estilo `cinematic` o `realistic`) y `still`.

## Pasos

1. **Plan.** Tomasa y material visual en `plan.md` (sirve también como guion base).
2. **Tu voz o cámara.** Espera upload → `narration.wav`.
3. **Escenas.** `scenes.json` a partir del plan.
4. **Video.** `out/final.mp4`.
