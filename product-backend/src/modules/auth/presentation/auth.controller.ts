import {
  Body,
  Controller,
  NotFoundException,
  Request as NestRequest,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { RateLimit } from 'nestjs-rate-limiter';
import { StructuredAuditLogger } from '../../audit/infrastructure/structured-audit-logger.service';
import { User } from '../../users/domain/user.interface';
import { AuthService } from '../application/auth.service';
import { LoginDto } from '../contracts/login.dto';
import { RegisterDto } from '../contracts/register.dto';
import {
  accessTokenCookieMaxAgeMs,
  refreshTokenCookieMaxAgeMs,
} from '../domain/jwt.constants';
import { isSelfRegistrationEnabled } from '../domain/registration.policy';
import { Public } from '../security/decorators/public.decorator';
import { LocalAuthGuard } from '../security/guards/local-auth.guard';
import { TokenService } from '../infrastructure/token.service';

/**
 * Ámbito de la cookie de refresh: solo se envía a `/auth/*`, así que ningún
 * otro endpoint (ni un XSS en una página cualquiera) la ve viajar.
 */
const REFRESH_COOKIE_PATH = '/auth';

function clientIp(req: Request): string | undefined {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') return xff.split(',')[0]?.trim();
  return req.ip;
}

function userAgent(req: Request): string | undefined {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua : undefined;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * `Secure` en las cookies de sesión. En VPS (HTTPS) queda en `true` tal como
 * siempre; el Kit local sirve la UI por `http://127.0.0.1`, y una cookie
 * `Secure` ahí jamás se enviaría (Safari/Firefox la descartan en HTTP claro).
 * La bandera explícita manda; sin ella, el comportamiento por entorno.
 * Exportada para poder probarla sin levantar Nest.
 */
export function isCookieSecure(): boolean {
  const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === 'false' || explicit === '0') return false;
  if (explicit === 'true' || explicit === '1') return true;
  return isProduction();
}

/**
 * Cookie del access token. El JWT caduca en `JWT_EXPIRATION`; el `maxAge` de la
 * cookie sigue la vida del refresh para que el front pueda renovar tras idle.
 */
function setAccessTokenCookie(
  res: Response,
  accessToken: string,
  rememberMe = false,
): void {
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: 'lax',
    maxAge: accessTokenCookieMaxAgeMs(rememberMe),
    path: '/',
  });
}

/** Cookie del refresh token: `strict` + acotada a `/auth`. */
function setRefreshTokenCookie(
  res: Response,
  refreshToken: string,
  rememberMe = false,
): void {
  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: 'strict',
    maxAge: refreshTokenCookieMaxAgeMs(rememberMe),
    path: REFRESH_COOKIE_PATH,
  });
}

/**
 * Borra las cookies de sesión. Hay que repetir `path` / `sameSite` / `secure`
 * tal como se emitieron: si no coinciden, el navegador ignora el clear y el
 * access JWT (aún válido hasta su `exp`) vuelve a abrir la sesión en /login.
 */
function clearAuthCookies(res: Response): void {
  const secure = isCookieSecure();
  const accessOpts = {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
  };
  const refreshOpts = {
    httpOnly: true,
    secure,
    sameSite: 'strict' as const,
    path: REFRESH_COOKIE_PATH,
  };
  const expired = { maxAge: 0, expires: new Date(0) };

  // Sobrescribir con valor vacío es más fiable que solo `clearCookie`.
  res.cookie('access_token', '', { ...accessOpts, ...expired });
  res.cookie('refresh_token', '', { ...refreshOpts, ...expired });
  res.clearCookie('access_token', accessOpts);
  res.clearCookie('refresh_token', refreshOpts);
  // Compatibilidad con sesiones anteriores, cuando el refresh se emitía en `/`.
  res.cookie('refresh_token', '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    ...expired,
  });
  res.clearCookie('refresh_token', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  });
}

@Controller('auth')
@ApiTags('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    private readonly audit: StructuredAuditLogger,
  ) {}

  @Post('login')
  @Public()
  @UseGuards(LocalAuthGuard)
  @RateLimit({
    keyPrefix: 'auth-login',
    // Diez por ventana y por cliente real: el bloqueo por cuenta (5 fallos,
    // 15 minutos) sigue siendo la barrera contra fuerza bruta; este límite solo
    // frena el rocío de contraseñas entre muchas cuentas.
    points: 10,
    duration: 300,
    errorMessage:
      'Demasiados intentos de inicio de sesión. Inténtalo más tarde.',
  })
  async login(
    @Body() loginDto: LoginDto,
    @NestRequest() req: Request & { user: User },
    @Res() res: Response,
  ) {
    const rememberMe = loginDto.rememberMe || false;
    const { accessToken, refreshToken, user } = await this.authService.login(
      req.user,
      rememberMe,
    );

    setAccessTokenCookie(res, accessToken, rememberMe);
    setRefreshTokenCookie(res, refreshToken, rememberMe);

    this.audit.emit({
      level: 'INFO',
      action: 'auth.login',
      result: 'SUCCESS',
      message: 'Sesión iniciada',
      actorUserId: user.id,
      actorEmail: user.email,
      module: 'auth',
      context: { rememberMe },
      ip: clientIp(req),
      userAgent: userAgent(req),
    });
    return res.json({ user });
  }

  @Post('register')
  @Public()
  @RateLimit({
    keyPrefix: 'auth-register',
    points: 5,
    duration: 3600,
    errorMessage: 'Demasiados registros desde esta IP. Inténtalo más tarde.',
  })
  async register(
    @Body() registerDto: RegisterDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // Invitation-only by default: the route answers as if it did not exist.
    if (!isSelfRegistrationEnabled()) throw new NotFoundException();
    const { accessToken, refreshToken, user } =
      await this.authService.register(registerDto);

    setAccessTokenCookie(res, accessToken, false);
    setRefreshTokenCookie(res, refreshToken, false);

    this.audit.emit({
      level: 'INFO',
      action: 'auth.register',
      result: 'SUCCESS',
      message: 'Usuario registrado',
      actorUserId: user.id,
      actorEmail: user.email,
      module: 'auth',
      ip: clientIp(req),
      userAgent: userAgent(req),
    });
    return res.json({ user });
  }

  @Post('refresh')
  @Public()
  @RateLimit({
    keyPrefix: 'auth-refresh',
    points: 20,
    duration: 300,
    errorMessage: 'Demasiadas renovaciones de sesión. Inténtalo más tarde.',
  })
  async refresh(@Req() req: Request, @Res() res: Response) {
    try {
      const rawToken: unknown = req.cookies?.['refresh_token'];
      const refreshToken = typeof rawToken === 'string' ? rawToken : undefined;
      if (!refreshToken) throw new Error('No refresh token');
      const isValid = await this.tokenService.isRefreshTokenValid(refreshToken);
      if (!isValid) throw new Error('Refresh token inválido o expirado');
      const payload = this.tokenService.verifyRefreshToken(refreshToken);
      const loginResult = await this.authService.loginFromPayload(payload);
      if (!loginResult) {
        return res.status(401).json({ error: 'Usuario no encontrado' });
      }
      const { accessToken, refreshToken: newRefreshToken, user } = loginResult;
      await this.tokenService.revokeRefreshToken(refreshToken);

      const rememberMe = payload.rememberMe === true;
      setAccessTokenCookie(res, accessToken, rememberMe);
      // `rememberMe` viene firmado en el refresh token presentado: las cookies
      // reemitidas conservan la política original (30d) en lugar de caer a 7d.
      setRefreshTokenCookie(res, newRefreshToken, rememberMe);

      return res.json({ user });
    } catch (_error) {
      return res
        .status(401)
        .json({ error: 'Refresh token inválido o expirado' });
    }
  }

  /**
   * Público a propósito: cerrar sesión debe funcionar aunque el access token ya
   * haya caducado. Revoca en BD el refresh token presentado y limpia cookies.
   */
  @Post('logout')
  @Public()
  async logout(@Req() req: Request, @Res() res: Response) {
    const rawToken: unknown = req.cookies?.['refresh_token'];
    const refreshToken = typeof rawToken === 'string' ? rawToken : undefined;
    if (refreshToken) {
      await this.tokenService.revokeRefreshToken(refreshToken);
    }
    clearAuthCookies(res);
    return res.json({ message: 'Logout exitoso' });
  }
}
