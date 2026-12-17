import { z } from 'zod';
import { normalizarISBN } from './isbn.ts';

export const id = z.int32().positive();
export const texto = z.string().trim().min(1);
export const textoOpcional = z.string().nullish().transform(valor => valor?.trim() || null);
export const archivoPortada = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.(?:avif|webp|png|jpe?g)$/i;
const positivoOpcional = z.int32().positive().nullable().default(null);

export const autor = z.strictObject({ nombre: texto, apellido: textoOpcional });
export const obra = z.strictObject({ autor_id: id, titulo: texto });
export const edicion = z.strictObject({
  obra_id: id,
  titulo_alternativo: textoOpcional,
  subtitulo: textoOpcional,
  isbn13: textoOpcional.transform((valor, ctx) => {
    if (valor === null) return null;
    try {
      return normalizarISBN(valor);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'ISBN inválido' });
      return z.NEVER;
    }
  }),
  editorial_id: id.nullable().default(null),
  idioma_id: id,
  anio_publicacion: positivoOpcional.refine(
    anio => anio === null || anio <= Math.min(9999, new Date().getFullYear() + 1),
    'El año de publicación supera el próximo año',
  ),
  cantidad_paginas: positivoOpcional,
  encuadernacion_id: id.nullable().default(null),
  sinopsis: textoOpcional,
  peso_gramos: positivoOpcional,
  portada: textoOpcional.pipe(z.string().regex(archivoPortada).nullable()),
  precio: positivoOpcional,
  stock: z.int32().nonnegative().default(0),
});

export type Edicion = z.infer<typeof edicion>;
export type Obra = z.infer<typeof obra>;
