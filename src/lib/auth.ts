import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { redis } from '@/db/redis';

export const SESSION_COOKIE_NAME = 'aegispay_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export type UserRole = 'USER' | 'ADMIN';

export interface SessionPayload {
  sid: string;
  userId: string;
  email: string;
  role: UserRole;
  exp: number; // Unix timestamp in seconds
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }
  return secret;
}

function sessionKey(sid: string): string {
  return `session:${sid}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;

  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');

  if (derivedBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, keyBuf);
}

export async function createSession(
  user: { userId: string; email: string; role: UserRole },
  ttlSeconds = SESSION_TTL_SECONDS
): Promise<{ token: string; sid: string }> {
  const sid = crypto.randomUUID();
  const fullPayload: SessionPayload = {
    sid,
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };

  await redis.set(
    sessionKey(sid),
    JSON.stringify({ userId: user.userId, role: user.role }),
    'EX',
    ttlSeconds
  );

  const data = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');

  return { token: `${data}.${signature}`, sid };
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.sid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function revokeSession(sid: string): Promise<void> {
  await redis.del(sessionKey(sid));
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const exists = await redis.exists(sessionKey(payload.sid));
  if (!exists) return null;

  return payload;
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ session: SessionPayload; errorResponse: null } | { session: null; errorResponse: NextResponse }> {
  const session = await getSession();

  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  if (!allowedRoles.includes(session.role)) {
    return {
      session: null,
      errorResponse: NextResponse.json({ error: 'Forbidden: insufficient role' }, { status: 403 }),
    };
  }

  return { session, errorResponse: null };
}