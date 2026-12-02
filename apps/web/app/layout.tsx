import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Kas Grup', description: 'Rencana kas 13 minggu terpusat' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
