import type { Detalle } from '../domain/libro.ts';
import { id, textoOpcional } from '../domain/modelo.ts';
import { conPortada, type Portadas } from '../portadas/portadas.ts';

export interface LecturaFicha {
  buscarVisible(id: number): Promise<Detalle | null>;
}

export async function obtenerLibro(parametro: string, fichas: LecturaFicha, portadas: Portadas) {
  if (!/^\d+$/.test(parametro)) return null;
  const numero = id.safeParse(Number(parametro));
  if (!numero.success) return null;
  const fila = await fichas.buscarVisible(numero.data);
  if (!fila) return null;
  return {
    ...await conPortada(fila, portadas),
    idioma: fila.idioma.trim(),
    anio: fila.anio_publicacion,
    paginas: fila.cantidad_paginas,
    peso: fila.peso_gramos,
    isbn: fila.isbn13,
    sinopsis: textoOpcional.parse(fila.sinopsis),
    categorias: fila.categorias,
  };
}

export type Ficha = NonNullable<Awaited<ReturnType<typeof obtenerLibro>>>;
