'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Navigasi({ pts, grup, pemilik }: { pts: { id: string; nama: string }[]; grup: boolean; pemilik: boolean }) {
  const p = usePathname();
  const tautan: { href: string; label: string; tampil: boolean }[] = [
    { href: '/', label: 'Menara', tampil: true },
    ...pts.map((x) => ({ href: `/pt/${x.id}`, label: x.nama.replace(/\s*\(REKAAN\)/, ''), tampil: true })),
    { href: '/dana-pusat', label: 'Dana Pusat', tampil: true },
    { href: '/lab', label: 'Lab', tampil: grup },
    { href: '/pekerjaan', label: 'Pekerjaan', tampil: true },
    { href: '/antarperusahaan', label: 'Antarperusahaan', tampil: true },
    { href: '/utang', label: 'Utang', tampil: true },
    { href: '/akurasi', label: 'Akurasi', tampil: true },
    { href: '/audit', label: 'Audit', tampil: true },
    { href: '/pengaturan', label: 'Pengaturan', tampil: pemilik },
  ];
  return (
    <nav className="flex flex-wrap gap-1 text-xs" aria-label="utama">
      {tautan.filter((t) => t.tampil).map((t) => {
        const aktif = t.href === '/' ? p === '/' : p.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className="px-2 py-1 rounded" aria-current={aktif ? 'page' : undefined}
            style={{ background: aktif ? 'var(--aksen-lembut)' : 'transparent', color: aktif ? 'var(--aksen)' : 'var(--teks-2)', textDecoration: 'none', fontWeight: 600 }}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
