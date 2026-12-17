import { obtenerPool } from '../../../server/db/pool.ts';
import { columnasLibro, tablasLibro, visible } from '../consulta.ts';
import type { Detalle } from '../domain/libro.ts';
import type { LecturaFicha } from './obtener.ts';

const sqlFicha = `
  SELECT ${columnasLibro},
    i.nombre AS idioma, e.anio_publicacion, e.cantidad_paginas, e.peso_gramos,
    e.isbn13, e.sinopsis,
    ARRAY(
      SELECT btrim(c.nombre) FROM obra_categoria oc
      JOIN categorias c ON c.id = oc.categoria_id
      WHERE oc.obra_id = o.id ORDER BY c.nombre COLLATE nombre_sin_acentos
    ) AS categorias
  ${tablasLibro}
  JOIN idiomas i ON i.id = e.idioma_id
  WHERE e.id = $1 AND ${visible}`;

export const fichasPostgres: LecturaFicha = {
  async buscarVisible(id) {
    const { rows } = await obtenerPool().query<Detalle>(sqlFicha, [id]);
    return rows[0] ?? null;
  },
};
