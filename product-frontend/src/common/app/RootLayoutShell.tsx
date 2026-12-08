import { GA_MEASUREMENT_ID, GoogleAnalytics } from '@/common/analytics/GoogleAnalytics';
import fonts from '@/common/styles/fonts';
import { QueryProvider } from '@/common/providers/QueryProvider';
import { NotificationProvider } from '@/common/notifications/NotificationProvider';
import { ThemeProvider } from '@/common/theme/ThemeProvider';
import { resolveUserTheme } from '@/common/theme/theme.server';
import { siteConfig } from '@/site.config';
import styles from '@/common/styles/root-layout.module.css';
import '@/common/styles/globals.css';
import '@/common/styles/reset.css';

/**
 * Shell raíz de la aplicación (Server Component).
 *
 * Resuelve el tema del usuario ANTES de emitir el HTML, de modo que la paleta
 * personalizada viaja en la respuesta inicial y no hay parpadeo de colores.
 */
export async function RootLayoutShell({ children }: { children: React.ReactNode }) {
  const initialTheme = await resolveUserTheme();

  return (
    <html lang={siteConfig.locale.toLowerCase()}>
      <head>
        <GoogleAnalytics GA_MEASUREMENT_ID={GA_MEASUREMENT_ID} />
      </head>
      <body
        className={`${fonts.heading.variable} ${fonts.body.variable} ${fonts.accent.variable} ${styles.body}`}
        suppressHydrationWarning={true}
      >
        <ThemeProvider initial={initialTheme}>
          <QueryProvider>
            <NotificationProvider>{children}</NotificationProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
