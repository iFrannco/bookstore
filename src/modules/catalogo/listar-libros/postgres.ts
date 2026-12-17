import { obtenerPool } from '../../../server/db/pool.ts';
import { columnasLibro, tablasLibro, visible } from '../consulta.ts';
import type { Resumen } from '../domain/libro.ts';
import type { LecturaCatalogo } from './listar.ts';

const sqlListado = `
  SELECT ${columnasLibro}
  ${tablasLibro}
  WHERE ${visible}
  ORDER BY btrim(coalesce(e.titulo_alternativo, o.titulo)) COLLATE nombre_sin_acentos, e.id`;

export const catalogoPostgres: LecturaCatalogo = {
  async listarVisibles() {
    const { rows } = await obtenerPool().query<Resumen>(sqlListado);
    return rows;
  },
};
