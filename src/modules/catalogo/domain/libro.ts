import { texto, textoOpcional, type Edicion, type Obra } from './modelo.ts';

export type Resumen = Pick<Edicion,
  'obra_id' | 'titulo_alternativo' | 'subtitulo' | 'portada' | 'precio' | 'stock'
> & Pick<Obra, 'titulo'> & {
  id: number;
  autor: string;
  editorial: string | null;
  encuadernacion: string | null;
};

export type Detalle = Resumen & Pick<Edicion,
  'isbn13' | 'anio_publicacion' | 'cantidad_paginas' | 'sinopsis' | 'peso_gramos'
> & { idioma: string; categorias: string[] };

const pesos = new Intl.NumberFormat('es-AR');

export function tituloVisible(libro: Pick<Resumen, 'titulo_alternativo' | 'titulo'>) {
  return textoOpcional.parse(libro.titulo_alternativo) ?? texto.parse(libro.titulo);
}

export function slugDe(titulo: string) {
  return titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'libro';
}

export function presentarLibro(libro: Resumen) {
  const titulo = tituloVisible(libro);
  const slug = slugDe(titulo);
  return {
    id: libro.id,
    obraId: libro.obra_id,
    titulo,
    subtitulo: textoOpcional.parse(libro.subtitulo),
    autor: libro.autor.trim(),
    editorial: textoOpcional.parse(libro.editorial),
    encuadernacion: textoOpcional.parse(libro.encuadernacion),
    precio: libro.precio === null ? 'Consultar precio' : '$' + pesos.format(libro.precio),
    disponible: libro.stock > 0,
    url: `/libros/${libro.id}/${encodeURIComponent(slug)}`,
  };
}
