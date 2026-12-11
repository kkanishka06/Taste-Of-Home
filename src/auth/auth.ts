import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Request, Response, NextFunction } from 'express';

export type UserRole = 'customer' | 'chef' | 'admin';

export interface AuthUser {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  locality: string;
  chef_id?: string | null;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim().length >= 16
    ? process.env.AUTH_SECRET.trim()
    : RUNTIME_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

interface TokenPayload {
  sub: string;
  email: string;
  full_name: string;
  role: UserRole;
  locality: string;
  chef_id?: string | null;
  exp: number;
}

export function signAuthToken(user: AuthUser, ttlSeconds = 60 * 60 * 12): string {
  const payload: TokenPayload = {
    sub: user.user_id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    locality: user.locality,
    chef_id: user.chef_id ?? null,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyAuthToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      user_id: parsed.sub,
      email: parsed.email,
      full_name: parsed.full_name,
      role: parsed.role,
      locality: parsed.locality,
      chef_id: parsed.chef_id ?? null,
    };
  } catch {
    return null;
  }
}

export function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = verifyAuthToken(token);
    if (user) {
      req.authUser = user;
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required (Bearer token missing).' });
    return;
  }
  const user = verifyAuthToken(authHeader.slice(7).trim());
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.authUser) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const user = verifyAuthToken(authHeader.slice(7).trim());
        if (user) req.authUser = user;
      }
    }
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Forbidden: requires role ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export function isEnvAdminPasscodeConfigured(): boolean {
  return Boolean(
    process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0,
  );
}

export function hasClaimedAdminCredential(db: DatabaseSync): boolean {
  const row = db
    .prepare(`SELECT COUNT(*) AS cnt FROM admin_credentials`)
    .get() as { cnt: number };
  return row.cnt > 0;
}

export function verifyAdminPasscode(db: DatabaseSync, passcode: string): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && envPasscode.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const row = db
    .prepare(`SELECT password_hash FROM admin_credentials LIMIT 1`)
    .get() as { password_hash: string } | undefined;
  if (!row) return false;
  return verifyPassword(passcode, row.password_hash);
}
