import { NextResponse } from 'next/server';
import { modeAplikasi } from '@/lib/sesi';
import { resetDemo } from '@/lib/sumber/demo';

/** Hanya untuk uji layar: kembalikan data demo REKAAN ke awal. Mati kecuali KAS_UJI=1 dan mode demo. */
export async function POST() {
  if (process.env.KAS_UJI !== '1' || modeAplikasi() !== 'demo') return new NextResponse('tidak ada', { status: 404 });
  resetDemo();
  return NextResponse.json({ ok: true });
}
