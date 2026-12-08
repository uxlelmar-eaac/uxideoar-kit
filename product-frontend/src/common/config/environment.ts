import { z } from 'zod';

/**
 * Configuración de entorno del cliente.
 *
 * Solo expone lo que el transporte HTTP necesita. La identidad del sitio
 * (`APP_NAME`, versión, descripción…) NO vive aquí: su fuente única es
 * `src/site.config.ts`.
 */
const clientEnvSchema = z.object({
  NEXT_PUBLIC_URL_BACK: z
    .string()
    .optional()
    .transform(v => (v != null && v.trim() !== '' ? v.trim() : 'http://localhost:4005'))
    .pipe(z.string().url()),
});

type ClientEnv = z.infer<typeof clientEnvSchema>;

function loadClientEnv(): ClientEnv {
  const result = clientEnvSchema.safeParse(process.env);
  if (!result.success) {
    const msg = result.error.flatten().fieldErrors;
    if (process.env.NODE_ENV === 'development') {
      console.warn('[config] NEXT_PUBLIC_URL_BACK inválida:', msg);
    }
    return { NEXT_PUBLIC_URL_BACK: 'http://localhost:4005' };
  }
  return result.data;
}

const clientEnv = loadClientEnv();

export const config = {
  BACKEND_URL: clientEnv.NEXT_PUBLIC_URL_BACK,
} as const;
