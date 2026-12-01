import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { db, DbUserRow } from './db.js';

// Session signing key from env or secure in-memory random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'arogya_session';

export interface AuthenticatedRequest extends Request {
  user?: DbUserRow;
  authViaCookie?: boolean;
}

/**
 * Hash password using per-user random salt + scrypt
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify password using constant-time comparison
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

/**
 * Sign stateless HMAC-SHA256 session token
 */
export function signSessionToken(userId: string, role: string, ttlSeconds: number): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      role,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/**
 * Verify session token signature and expiry
 */
export function verifySessionToken(token: string): { uid: string; role: string; exp: number } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Parse Cookie header safely
 */
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

/**
 * Set session cookie with iframe-safe HTTPS attributes when applicable
 */
export function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const cookieOpts: Record<string, any> = {
    httpOnly: true,
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  };
  if (isHttps) {
    cookieOpts.partitioned = true;
  }
  if (rememberMe) {
    cookieOpts.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
  }
  res.cookie(SESSION_COOKIE_NAME, token, cookieOpts);
}

/**
 * Clear session cookie
 */
export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const cookieOpts: Record<string, any> = {
    httpOnly: true,
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  };
  if (isHttps) {
    cookieOpts.partitioned = true;
  }
  res.clearCookie(SESSION_COOKIE_NAME, cookieOpts);
}

/**
 * Extract authenticated user from Bearer header or HttpOnly cookie
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.get('authorization');
  let token = '';
  let viaCookie = false;

  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.get('cookie'));
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }

  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    return;
  }

  // Verify CSRF protection on mutating requests authenticated solely via cookie
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const xRequestedWith = req.get('x-requested-with');
    const origin = req.get('origin');
    const expectedHost = req.get('x-forwarded-host') || req.get('host');

    let originMatchesHost = false;
    if (origin && expectedHost) {
      try {
        const originHost = new URL(origin).host;
        originMatchesHost = originHost === expectedHost;
      } catch {
        originMatchesHost = false;
      }
    }

    if (!originMatchesHost && xRequestedWith !== 'ArogyaLink') {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.uid) as DbUserRow | undefined;
  if (!user) {
    res.status(401).json({ error: 'User account no longer exists.' });
    return;
  }

  req.user = user;
  req.authViaCookie = viaCookie;
  next();
}

// Validation helpers
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function normalizeMobile(mobile: string): string {
  return mobile.replace(/[\s\-()]/g, '').trim();
}

export function isValidMobile(mobile: string): boolean {
  const normalized = normalizeMobile(mobile);
  // Allow optional leading + followed by 10 to 15 digits
  return /^\+?\d{10,15}$/.test(normalized);
}

export function isValidProfilePicture(pic: string | undefined | null): boolean {
  if (!pic || pic.trim() === '') return true;
  if (pic.length > 2_000_000) return false; // 2MB cap
  // Allow only raster data:image URIs (exclude svg+xml to prevent embedded scripts)
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(pic);
}
