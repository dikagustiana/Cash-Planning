import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { COOKIE_DEMO, klienSupabase, modeAplikasi } from '@/lib/sesi';

export async function POST(req: Request) {
  if (modeAplikasi() === 'demo') (await cookies()).delete(COOKIE_DEMO);
  else await (await klienSupabase()).auth.signOut();
  return NextResponse.redirect(new URL('/masuk', req.url), 303);
}
