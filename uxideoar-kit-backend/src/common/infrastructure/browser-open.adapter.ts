import { spawn } from 'node:child_process';

/**
 * Abre la URL en el navegador del sistema, sin shell:
 * - Linux: `xdg-open <url>`
 * - macOS: `open <url>`
 * - Windows: `rundll32 url.dll,FileProtocolHandler <url>` (evita `cmd /c start`,
 *   cuyo parseo de comillas es fuente clásica de inyección).
 */
export const openInBrowser = (url: string): Promise<boolean> =>
  new Promise(resolve => {
    let command: string;
    let args: string[];
    if (process.platform === 'darwin') {
      command = 'open';
      args = [url];
    } else if (process.platform === 'win32') {
      command = 'rundll32';
      args = ['url.dll,FileProtocolHandler', url];
    } else {
      command = 'xdg-open';
      args = [url];
    }
    const child = spawn(command, args, { shell: false, stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
