import { Injectable } from '@nestjs/common';
import { RateLimiterGuard } from 'nestjs-rate-limiter';

/**
 * `nestjs-rate-limiter` extrae la IP con una expresión regular que SOLO acepta
 * IPv4: con un cliente IPv6 devuelve `undefined` y todos esos clientes acaban
 * compartiendo el mismo cubo (5 intentos de login para todo el mundo).
 *
 * Esta subclase normaliza la clave: IPv4, IPv4 mapeada en IPv6 (`::ffff:x.x.x.x`)
 * o IPv6 completa, con reserva al socket y, en último caso, una clave fija.
 */
@Injectable()
export class RateLimiterIpGuard extends RateLimiterGuard {
  protected getIpFromRequest(request: {
    ip?: string;
    socket?: { remoteAddress?: string };
  }): string {
    const raw = request?.ip || request?.socket?.remoteAddress || '';
    if (!raw) return 'unknown';
    // `::ffff:203.0.113.4` → `203.0.113.4`
    const mapped = raw.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
    return mapped?.[0] ?? raw;
  }
}
