import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSession,
  verifyPassword,
  type UserRole,
} from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid email and password are required' }, { status: 400 });
  }

  const user = await db
    .selectFrom('users')
    .select(['id', 'email', 'role', 'password_hash'])
    .where('email', '=', parsed.data.email.toLowerCase())
    .executeTakeFirst();

  if (!user || !user.password_hash || !verifyPassword(parsed.data.password, user.password_hash)) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  const { token } = await createSession({
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
  });

  const response = NextResponse.json({
    user: { id: user.id, email: user.email, role: user.role },
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return response;
}