import { templatPaket, templatXlsx } from '@/lib/paket';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ jenis: string }> }) {
  const { jenis } = await params;
  if (jenis === 'json') {
    return new Response(JSON.stringify(templatPaket(), null, 2), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="paket-awal-templat.json"' },
    });
  }
  if (jenis === 'xlsx') {
    const isi = await templatXlsx();
    return new Response(isi as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="paket-awal-templat.xlsx"',
      },
    });
  }
  return new Response('Jenis tidak dikenal (json atau xlsx).', { status: 404 });
}
