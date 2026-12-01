'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_DEMO, klienSupabase, modeAplikasi } from '@/lib/sesi';
import { dataDemo } from '@/lib/sumber/demo';

export async function masukDemo(fd: FormData) {
  if (modeAplikasi() !== 'demo') throw new Error('bukan mode demo');
  const id = String(fd.get('pengguna') ?? '');
  if (!dataDemo().anggota.some((a) => a.userId === id)) throw new Error('pengguna demo tidak dikenal');
  (await cookies()).set(COOKIE_DEMO, id, { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/');
}

export async function masukSupabase(_prev: { pesan: string } | null, fd: FormData) {
  const sb = await klienSupabase();
  const { error } = await sb.auth.signInWithPassword({ email: String(fd.get('email') ?? ''), password: String(fd.get('sandi') ?? '') });
  if (error) return { pesan: `Gagal masuk: ${error.message}` };
  redirect('/');
}
