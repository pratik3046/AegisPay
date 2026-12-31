import { NextResponse } from 'next/server';
import { listOpenReviews } from '@/services/review.service';
import { requireRole } from '@/lib/auth';

export async function GET() {
  const { errorResponse } = await requireRole(['ADMIN']);
  if (errorResponse) return errorResponse;

  try {
    const reviews = await listOpenReviews();
    return NextResponse.json({ count: reviews.length, data: reviews }, { status: 200 });
  } catch (error) {
    console.error('Failed to list reviews:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}