import { constants } from 'node:fs';
import { open, lstat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { archivoPortada } from '../domain/modelo.ts';
import type { Portadas } from './portadas.ts';

const tipos: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif',
};

function ruta(archivo: string) {
  const dir = process.env.PORTADAS_DIR;
  return dir && isAbsolute(dir) && archivoPortada.test(archivo) ? join(dir, archivo) : null;
}

export const portadasLocales: Portadas = {
  async urlPublica(archivo) {
    const destino = ruta(archivo);
    if (!destino) return null;
    const datos = await lstat(destino).catch(() => null);
    return datos?.isFile() ? '/portadas/' + archivo : null;
  },
};

export async function leerPortada(archivo: string) {
  const destino = ruta(archivo);
  if (!destino) return null;
  // No seguir enlaces aunque cambie el archivo entre la ficha y el GET.
  const fichero = await open(destino, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch(() => null);
  if (!fichero) return null;
  try {
    if (!(await fichero.stat()).isFile()) return null;
    const extension = archivo.split('.').pop()!.toLowerCase();
    return { tipo: tipos[extension], datos: await fichero.readFile() };
  } finally {
    await fichero.close();
  }
}
