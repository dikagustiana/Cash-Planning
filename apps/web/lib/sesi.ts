/**
 * Sesi & pemilihan sumber data. Mode demo bila variabel Supabase kosong atau KAS_MODE=demo.
 * Demo: pengguna dipilih di /masuk (cookie). Supabase: login Supabase Auth, peran dari tabel anggota.
 */
import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import type { Anggota } from '@kas/data';
import type { KonteksPermintaan, Mode, SumberData } from './sumber/jenis';
import { SumberDemo, dataDemo } from './sumber/demo';
import { SumberSupabase } from './sumber/supabase';

export const COOKIE_DEMO = 'kas_demo_pengguna';

export function modeAplikasi(): Mode {
  if (process.env.KAS_MODE === 'demo') return 'demo';
  return process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'supabase' : 'demo';
}

export async function klienSupabase() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (daftar) => {
        try { for (const c of daftar) jar.set(c.name, c.value, c.options); } catch { /* dipanggil dari Server Component: abaikan */ }
      },
    },
  });
}

export async function ambilSumber(): Promise<SumberData | null> {
  if (modeAplikasi() === 'demo') {
    const id = (await cookies()).get(COOKIE_DEMO)?.value;
    const a = dataDemo().anggota.find((x) => x.userId === id && x.aktif);
    return a ? new SumberDemo({ mode: 'demo', anggota: a }) : null;
  }
  const sb = await klienSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data: row } = await sb.from('anggota').select('user_id, nama, peran, aktif').eq('user_id', u.user.id).maybeSingle();
  if (!row || !row.aktif) return null;
  const { data: pts } = await sb.from('anggota_pt').select('pt_id').eq('user_id', u.user.id);
  const anggota: Anggota = { userId: row.user_id, nama: row.nama, peran: row.peran, aktif: row.aktif, email: u.user.email ?? '', ptIds: (pts ?? []).map((p: { pt_id: string }) => p.pt_id) };
  return new SumberSupabase({ mode: 'supabase', anggota }, sb);
}

export async function wajibSumber(): Promise<SumberData> {
  const s = await ambilSumber();
  if (!s) redirect('/masuk');
  return s;
}

/** "Dari mana" untuk jejak persetujuan. */
export async function konteks(layar: string): Promise<KonteksPermintaan> {
  const h = await headers();
  return { ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip'), agen: h.get('user-agent'), layar };
}
