import { presentarLibro, type Resumen } from '../domain/libro.ts';

export interface Portadas {
  urlPublica(archivo: string): Promise<string | null>;
}

export async function conPortada(libro: Resumen, portadas: Portadas) {
  const imagen = libro.portada ? await portadas.urlPublica(libro.portada) : null;
  return { ...presentarLibro(libro), imagen };
}

export type Libro = Awaited<ReturnType<typeof conPortada>>;
