import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createUserWithWallet } from '@/app/services/wallet.service';

const createUserSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  currency: z.string().length(3).default('INR'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await createUserWithWallet(parsed.data);

    return NextResponse.json(
      {
        message: 'User and wallet created successfully',
        data: result,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      return NextResponse.json(
        { error: 'A user with this email already exists' },
        { status: 409 }
      );
    }

    console.error('Failed to create user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
