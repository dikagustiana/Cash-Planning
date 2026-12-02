/** Muat + pandangan untuk Server Component, sekali per permintaan. */
import 'server-only';
import { cache } from 'react';
import { wajibSumber } from './sesi';
import { bangunPandangan } from './pandangan';

export const muatSemua = cache(async () => {
  const sumber = await wajibSumber();
  const isi = await sumber.muat();
  const hariIni = sumber.hariIni();
  const p = bangunPandangan(isi, hariIni);
  return { sumber, sesi: sumber.sesi, isi, p, hariIni };
});
