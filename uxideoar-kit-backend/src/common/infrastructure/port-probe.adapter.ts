import { createServer } from 'node:net';

/**
 * Comprobación TCP en `127.0.0.1:<port>`. `doctor` la usa para saber si el
 * puerto de la UI está libre o ya lo tiene el propio stack del Kit.
 */
export const isPortFree = (
  port: number,
  host = '127.0.0.1',
): Promise<boolean> =>
  new Promise(resolve => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
