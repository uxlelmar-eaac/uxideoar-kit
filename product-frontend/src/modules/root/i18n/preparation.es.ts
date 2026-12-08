/**
 * Copy of the ROOT «Preparación» page. The check ids match
 * `GET /root/preparation` (backend `root/domain/preparation-checks.ts`); the
 * versions and commands come from the backend Dockerfile, package.json,
 * docker-compose.yml and the deploy guide.
 */
import type {
  PreparationGroup,
  PreparationNeed,
  PreparationStatus,
} from '../hooks/useRootPreparation';

export interface PreparationItemCopy {
  title: string;
  why: string;
  install?: readonly string[];
}

export interface PreparationStepCopy {
  title: string;
  description: string;
  commands: readonly string[];
}

export const preparationCopy = {
  eyebrow: 'Panel root',
  title: 'Preparación del servidor',
  subtitle: 'Qué tiene este servidor de lo que pide Uxideoar. Instala o apaga cada pieza aquí.',
  refresh: 'Revisar',
  loading: 'Revisando el servidor',
  errorTitle: 'No se pudo revisar el servidor',
  errorDescription: 'Intenta de nuevo en unos segundos.',
  retry: 'Reintentar',
  copy: 'Copiar',
  copied: 'Copiado',
  environment: 'Entorno',
  checkedAt: 'Revisado',
  allReady: 'Todo lo obligatorio está listo.',
  someMissing: (count: number) =>
    count === 1 ? 'Falta 1 pieza obligatoria.' : `Faltan ${count} piezas obligatorias.`,
  quickStartTitle: 'Instalación manual completa (Debian / Ubuntu)',
  quickStartIntro:
    'Para una máquina nueva, en este orden. Con Docker basta el paso 1 y «Con Docker».',
  checklistTitle: 'Estado de este servidor',
  summary: {
    ok: 'listos',
    missing: 'faltan',
    warning: 'avisos',
    off: 'sin configurar',
  } satisfies Record<PreparationStatus, string>,
  status: {
    ok: 'Listo',
    missing: 'Falta',
    warning: 'Revisar',
    off: 'Sin configurar',
  } satisfies Record<PreparationStatus, string>,
  need: {
    required: 'Obligatorio',
    recommended: 'Recomendado',
    optional: 'Opcional',
  } satisfies Record<PreparationNeed, string>,
  groups: {
    runtime: 'Entorno de ejecución',
    system: 'Programas del sistema',
    database: 'Base de datos',
    config: 'Variables de entorno (.env)',
    storage: 'Carpetas de datos',
    sidecars: 'Motores de animación (opcionales)',
  } satisfies Record<PreparationGroup, string>,
};

export const preparationSteps: readonly PreparationStepCopy[] = [
  {
    title: '1. Paquetes del sistema',
    description:
      'ffmpeg y ffprobe arman los videos; DejaVu dibuja los subtítulos; openssl lo pide Prisma; unzip instala los agentes por suscripción.',
    commands: [
      'sudo apt-get update',
      'sudo apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core python3 python3-venv openssl unzip curl ca-certificates git',
    ],
  },
  {
    title: '2. Node.js 24 y pnpm',
    description:
      'El backend acepta Node 20 o superior, pero Docker y CI usan Node 24. pnpm 12.4.2 queda fijado por packageManager.',
    commands: [
      'curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash',
      'source ~/.nvm/nvm.sh && nvm install 24 && nvm alias default 24',
      'corepack enable',
    ],
  },
  {
    title: '3. PostgreSQL 17',
    description:
      'Una base vacía para Uxideoar. También puedes usar el perfil db de docker-compose.',
    commands: [
      'sudo apt-get install -y postgresql',
      'sudo -u postgres psql -c "CREATE USER uxideoar WITH PASSWORD \'<CONTRASEÑA>\';"',
      'sudo -u postgres psql -c "CREATE DATABASE uxideoar_db OWNER uxideoar;"',
    ],
  },
  {
    title: '4. Voz (edge-tts)',
    description:
      'La narración usa edge-tts en un entorno de Python propio, dentro de la carpeta del backend.',
    commands: [
      'cd uxideoar-backend',
      'python3 -m venv .venv-voz && .venv-voz/bin/pip install "edge-tts==7.3.1"',
    ],
  },
  {
    title: '5. Backend',
    description:
      'Copia la plantilla, rellena los valores reales y genera los secretos con openssl. Al arrancar aplica las migraciones pendientes y crea el usuario ROOT.',
    commands: [
      'pnpm install --frozen-lockfile',
      'cp .env.example .env.development   # en producción: .env.production',
      'openssl rand -base64 48   # una vez para JWT_SECRET, otra para JWT_REFRESH_SECRET y otra para AI_SECRET_KEY',
      'pnpm prisma:generate && pnpm prisma:migrate:status:dev',
      'pnpm dev   # producción: pnpm build && pnpm prisma:migrate:prod && pnpm prod',
    ],
  },
  {
    title: '6. Frontend',
    description:
      'NEXT_PUBLIC_URL_BACK apunta al backend; las variables NEXT_PUBLIC_* se congelan al compilar.',
    commands: [
      'cd ../uxideoar-frontend && pnpm install --frozen-lockfile',
      'cp .env.example .env.local   # NEXT_PUBLIC_URL_BACK=http://localhost:4005',
      'pnpm dev   # producción: pnpm build && pnpm start (puerto 3005)',
    ],
  },
  {
    title: '7. Micrófono desde otros dispositivos (HTTPS en la red local)',
    description:
      'Los navegadores solo dejan grabar la voz en https:// o en localhost; por http://<IP>:3005 el botón Grabar explica el motivo. Con pnpm dev corriendo, este proxy sirve el mismo frontend en https://<IP>:3443 (también recarga en vivo). La primera vez crea con openssl una autoridad local en ~/.local/share/uxideoar/https-lan, válida solo para IPs privadas y nombres .local. En el teléfono: abre https://<IP>:3443, acepta el aviso de certificado (o instala https://<IP>:3443/uxideoar-ca.crt: en iPhone actívala en Ajustes → General → Información → Ajustes de confianza de certificados; en Android, Ajustes → Seguridad → Instalar certificado de CA) y permite el micrófono. Abre el puerto 3443 en el firewall si lo usas. El backend no cambia: el navegador sigue hablando con /backend del mismo origen. Alternativa: next dev --experimental-https con --experimental-https-key y --experimental-https-cert apuntando a un certificado que incluya la IP.',
    commands: [
      'cd uxideoar-frontend && pnpm dev   # en una terminal',
      'pnpm dev:https-lan   # en otra: https://<IP>:3443 (HTTPS_LAN_PORT y HTTPS_LAN_TARGET lo cambian)',
      'sudo ufw allow 3443/tcp   # solo si el firewall está activo',
    ],
  },
  {
    title: 'Con Docker (alternativa a los pasos 2 a 6)',
    description: 'Docker con Compose v2. Las redes externas se crean una sola vez por servidor.',
    commands: [
      'docker network create rd_uxideoar && docker network create rd_proxy',
      'cd uxideoar-backend && cp .env.example .env && docker compose build',
      'docker compose --profile db up -d   # sin --profile db si la base es externa',
      'docker compose exec backend curl -s localhost:4005/health',
    ],
  },
];

const envItem = (title: string, why: string): PreparationItemCopy => ({
  title,
  why,
  install: [`${title}=<VALOR>   # en .env.development o .env.production`],
});

export const preparationItems: Readonly<Record<string, PreparationItemCopy>> = {
  node: {
    title: 'Node.js 24',
    why: 'Corre el backend (NestJS) y el frontend (Next.js). Mínimo Node 20.',
    install: ['source ~/.nvm/nvm.sh && nvm install 24 && corepack enable'],
  },
  'tool:ffmpeg': {
    title: 'ffmpeg',
    why: 'Une escenas, voz, música y subtítulos en el MP4 final.',
    install: ['sudo apt-get install -y ffmpeg'],
  },
  'tool:ffprobe': {
    title: 'ffprobe',
    why: 'Mide la duración de audios y clips antes de montar el video. Viene con ffmpeg.',
    install: ['sudo apt-get install -y ffmpeg'],
  },
  'tool:edgeTts': {
    title: 'edge-tts (voz)',
    why: 'Sintetiza la narración. Se busca en RENDER_TTS_BIN o en .venv-voz/bin/edge-tts.',
    install: ['python3 -m venv .venv-voz && .venv-voz/bin/pip install "edge-tts==7.3.1"'],
  },
  'tool:python3': {
    title: 'Python 3 con venv',
    why: 'Necesario para instalar edge-tts.',
    install: ['sudo apt-get install -y python3 python3-venv'],
  },
  'tool:openssl': {
    title: 'OpenSSL',
    why: 'Lo pide el motor de Prisma y sirve para generar los secretos.',
    install: ['sudo apt-get install -y openssl'],
  },
  'tool:unzip': {
    title: 'unzip',
    why: 'Instala los agentes de IA por suscripción.',
    install: ['sudo apt-get install -y unzip'],
  },
  font: {
    title: 'Fuente DejaVu Sans',
    why: 'Dibuja los subtítulos quemados en el video (RENDER_FONT_FILE).',
    install: ['sudo apt-get install -y fonts-dejavu-core'],
  },
  postgres: {
    title: 'PostgreSQL alcanzable',
    why: 'Guarda usuarios, proyectos y renders. Se conecta con DATABASE_URL.',
    install: ['sudo apt-get install -y postgresql   # o: docker compose --profile db up -d'],
  },
  migrations: {
    title: 'Migraciones de Prisma aplicadas',
    why: 'Las tablas deben estar al día con el código (aplicadas / en el repo).',
    install: ['pnpm prisma:migrate:prod   # desarrollo: pnpm prisma:migrate:dev'],
  },
  'env:DATABASE_URL': envItem('DATABASE_URL', 'Conexión a PostgreSQL.'),
  'env:JWT_SECRET': envItem(
    'JWT_SECRET',
    'Firma las sesiones. Mínimo 32 caracteres: openssl rand -base64 48.',
  ),
  'env:JWT_REFRESH_SECRET': envItem(
    'JWT_REFRESH_SECRET',
    'Firma la renovación de sesión. Distinto de JWT_SECRET.',
  ),
  'env:SUR_SEED_EMAIL': envItem(
    'SUR_SEED_EMAIL',
    'Correo del usuario ROOT que se crea al arrancar.',
  ),
  'env:SUR_SEED_PASSWORD': envItem('SUR_SEED_PASSWORD', 'Contraseña inicial del ROOT.'),
  'env:AI_SECRET_KEY': envItem(
    'AI_SECRET_KEY',
    'Cifra las llaves de IA de los usuarios. Obligatoria en producción.',
  ),
  'env:ALLOWED_ORIGINS': envItem(
    'ALLOWED_ORIGINS',
    'Dominios del frontend que pueden llamar a la API (CORS).',
  ),
  'env:FRONTEND_URL': envItem(
    'FRONTEND_URL',
    'A dónde vuelve el navegador tras conectar un proveedor de IA.',
  ),
  'env:PUBLIC_URL': envItem('PUBLIC_URL', 'Dirección pública usada en enlaces y correos.'),
  'env:SMTP_HOST': envItem(
    'SMTP_HOST',
    'Envío de correos (invitaciones, verificación). Sin él, el ROOT comparte el acceso a mano.',
  ),
  'env:GOOGLE_OAUTH_CLIENT_ID': envItem(
    'GOOGLE_OAUTH_CLIENT_ID',
    'Inicio de sesión con Google para Vertex. Va junto con GOOGLE_OAUTH_CLIENT_SECRET y GOOGLE_OAUTH_REDIRECT_URI.',
  ),
  'dir:RENDER_WORKSPACE_DIR': {
    title: 'Carpeta de renders',
    why: 'Videos, miniaturas y subtítulos. Por defecto var/render dentro del backend.',
    install: ['mkdir -p var/render   # o define RENDER_WORKSPACE_DIR'],
  },
  'dir:ASSETS_DIR': {
    title: 'Carpeta de la biblioteca',
    why: 'Imágenes y audios subidos o generados. Por defecto var/assets.',
    install: ['mkdir -p var/assets   # o define ASSETS_DIR'],
  },
  'dir:STUDIO_STORAGE_DIR': {
    title: 'Carpeta de proyectos del estudio',
    why: 'Archivos de cada proyecto. Por defecto storage/studio.',
    install: ['mkdir -p storage/studio   # o define STUDIO_STORAGE_DIR'],
  },
  'dir:AVATARS_STORAGE_DIR': {
    title: 'Carpeta de tomas de avatares',
    why: 'Las imágenes con fondo transparente de cada avatar. No aparecen en la Biblioteca. Por defecto storage/avatars.',
    install: ['mkdir -p storage/avatars   # o define AVATARS_STORAGE_DIR'],
  },
  'sidecar:MOTION_RENDERER_URL': {
    title: 'Motor motion (gráficos animados)',
    why: 'Anima escenas de pizarra, caricatura 2D y diagramas. Necesita MOTION_RENDERER_TOKEN.',
    install: ['docker compose --profile motion up -d --build'],
  },
  'sidecar:MANIM_RENDERER_URL': {
    title: 'Motor manim (diagramas y fórmulas)',
    why: 'Animaciones matemáticas con Manim. Necesita MANIM_RENDERER_TOKEN.',
    install: ['docker compose --profile manim up -d --build'],
  },
  'sidecar:GPU_WORKER_URL': {
    title: 'Worker GPU (clips con IA abierta)',
    why: 'Genera clips con modelos abiertos en una GPU NVIDIA. Necesita GPU_WORKER_TOKEN.',
    install: ['docker compose --profile gpu up -d --build'],
  },
  'sidecar:VOICE_CLONE_URL': {
    title: 'Motor de clonado de voz (local)',
    why: 'Clona voces en tu equipo con Chatterbox Multilingual (licencia MIT, sirve para uso comercial, habla español) y deja ajustar tono, velocidad y timbre en Voz y música → Biblioteca de voces. Funciona en CPU (unos 10 s por cada segundo de audio) y más rápido con GPU NVIDIA. Necesita VOICE_CLONE_TOKEN en producción. Los pesos (~3 GB) se guardan fuera del repositorio.',
    install: [
      '# Opción A, con Docker (pesos en el volumen voice-models):',
      'docker compose --profile voz up -d --build voice-clone   # --build: reconstruye si cambió el código',
      '# Opción B, en un entorno de Python 3.11+ fuera del repositorio:',
      'python3 -m venv ~/.local/share/uxideoar/venv-clonar && source ~/.local/share/uxideoar/venv-clonar/bin/activate',
      'pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu   # con GPU NVIDIA usa el índice cu124',
      'pip install -r sidecars/voice-clone/requirements.txt   # chatterbox-tts 0.1.7, fastapi y uvicorn',
      'cd sidecars/voice-clone && HF_HOME=~/.cache/uxideoar-voces VOICE_CLONE_TOKEN=<secreto> uvicorn app.main:app --host 127.0.0.1 --port 4400',
      '# En el .env del backend: VOICE_CLONE_URL=http://127.0.0.1:4400 y el mismo VOICE_CLONE_TOKEN; reinicia el backend.',
    ],
  },
  'sidecar:MATTE_URL': {
    title: 'Recorte de fondo de avatares (local)',
    why: 'Quita el fondo de cada toma de un avatar con BiRefNet (licencia MIT, uso comercial) y rembg de respaldo, limpia el halo, encuadra todas las tomas igual y rechaza las que tengan marco o restos de fondo. También mide el parecido con el ancla (DINOv2, Apache-2.0). Funciona en CPU: unos 10 a 15 s por toma y cerca de 1,5 GB de RAM mientras trabaja; el modelo se descarga de la memoria tras 5 minutos sin uso. Sin este motor no se pueden crear avatares a partir de fotos.',
    install: [
      '# Opción A, con Docker (pesos en el volumen matte-models):',
      'docker compose --profile avatares up -d --build matte   # --build: reconstruye si cambió el código',
      '# Opción B, en un entorno de Python 3.11+ fuera del repositorio:',
      'python3 -m venv ~/.local/share/uxideoar/venv-matte && source ~/.local/share/uxideoar/venv-matte/bin/activate',
      'pip install -r sidecars/matte/requirements.txt   # rembg (BiRefNet lite y u2netp), fastapi y uvicorn',
      'curl -L -o ~/.local/share/uxideoar/matte-models/dinov2-small-quantized.onnx https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx',
      'cd sidecars/matte && U2NET_HOME=~/.local/share/uxideoar/matte-models MATTE_TOKEN=<secreto> uvicorn app.main:app --host 127.0.0.1 --port 4410',
      '# En el .env del backend: MATTE_URL=http://127.0.0.1:4410 y el mismo MATTE_TOKEN; reinicia el backend.',
    ],
  },
};
