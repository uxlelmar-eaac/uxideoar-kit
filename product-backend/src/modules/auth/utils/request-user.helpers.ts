import { RequestWithUser } from '../contracts/request-with-user.interface';

/** Extrae el userId del request autenticado (AuthPayload.sub o LoginResult.user.id) */
export function getUserId(req: RequestWithUser): number | undefined {
  const u = req.user;
  if (!u) return undefined;
  if ('sub' in u && typeof u.sub === 'number') {
    return u.sub;
  }
  if (
    'user' in u &&
    u.user &&
    typeof (u.user as { id?: number }).id === 'number'
  ) {
    return (u.user as { id: number }).id;
  }
  return undefined;
}

/** Extrae el companyId del request (AuthPayload.companyId o user.company?.id) */
export function getCompanyId(
  req: RequestWithUser,
  queryCompanyId?: string,
): number | undefined {
  const q = queryCompanyId ? parseInt(queryCompanyId, 10) : NaN;
  if (!isNaN(q)) return q;
  const u = req.user;
  if (!u) return undefined;
  if ('companyId' in u && typeof u.companyId === 'number') {
    return u.companyId;
  }
  const withCompany = u as {
    user?: { company?: { id: number } };
    company?: { id: number };
  };
  return withCompany?.user?.company?.id ?? withCompany?.company?.id;
}
