/**
 * Penyegaran sesi Supabase Auth (cookie) di setiap permintaan — hanya di mode Supabase (P3 #12).
 * Mode demo: tidak melakukan apa pun.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (process.env.KAS_MODE === 'demo' || !url || !kunci) return NextResponse.next();
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, kunci, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (daftar) => {
        for (const c of daftar) req.cookies.set(c.name, c.value);
        res = NextResponse.next({ request: req });
        for (const c of daftar) res.cookies.set(c.name, c.value, c.options);
      },
    },
  });
  await sb.auth.getUser();
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
