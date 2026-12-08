---
name: crear-estilo
description: Crea un estilo de video nuevo con su card y playbook, o cambia uno del usuario. No edites los built-ins.
---

# Nuevo estilo

Trabajas para registrar un estilo del usuario (`tuya: true`). Los built-ins (noticiero, explicativo, reel, documental, cita) no se modifican: cópialos.

## Pasos

1. **Entender el video.** De qué van, duración, de dónde sale la voz, si hay persona en cámara. Formato: siempre **vertical** y **horizontal**. Pregunta en un solo mensaje. Listo cuando puedes describirlo en tres líneas y el usuario está de acuerdo.
2. **Partir del más parecido.** Elige base entre noticiero / explicativo / reel / documental / cita. Clona con `clone-from` o `POST /styles/user` usando esa base. Id en minúsculas con guiones (`receta-rapida`).
3. **Hacerlo suyo.** Reescribe el playbook (markdown) y las etapas mínimas: Guion → (Voz si aplica) → Video → Portada. Menciona Formato vertical y horizontal. Elige en `defaults.defaultSceneKinds` los tipos de escena del estilo ([ESCENAS.md](../video-base/ESCENAS.md)); si no los pones, sus escenas quedan como imagen fija.
4. **Registrar.** Guarda la card del usuario. Listo cuando aparece en el strip con `tuya: true`.
5. **Probar.** Dos renders cortos (vertical y horizontal) vía el pipeline. Arregla el estilo, no el video suelto.
6. **Entregar.** Resume qué hace el estilo y qué pedirá cada vez.

## Reglas

- Todo lo que ve el usuario, en español.
- Sencillo antes que completo: cuatro etapas que funcionan valen más que diez a medias.
- No toques built-ins; para algo parecido, nuevo `id`.
