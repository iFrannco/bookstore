import type { Pool } from 'pg';
import { referencias, validarEjemplo } from './validar-ejemplo.ts';

export async function cargarEjemplo(pool: Pool, entrada: unknown): Promise<boolean> {
  const datos = validarEjemplo(entrada);
  const cliente = await pool.connect();
  const tablas = ['autores', ...referencias, 'obras', 'obra_categoria', 'ediciones'] as const;
  type Tabla = typeof tablas[number];
  const ids = new Map<Tabla, Map<number, number>>();

  function resolver(tabla: Tabla, local: number | null): number | null {
    if (local === null) return null;
    const generado = ids.get(tabla)?.get(local);
    if (!generado) throw new Error(`No se resolvió el ID ${local} en ${tabla}`);
    return generado;
  }

  // Las tablas y columnas provienen sólo del código y de los esquemas estrictos.
  async function insertar(tabla: Tabla, local: number, fila: Record<string, unknown>) {
    const valores = Object.values(fila);
    const parametros = valores.map((_, i) => '$' + (i + 1));
    const resultado = await cliente.query<{ id: number }>(
      `INSERT INTO ${tabla} (${Object.keys(fila).join(', ')})
       VALUES (${parametros.join(', ')}) RETURNING id`, valores,
    );
    if (!ids.has(tabla)) ids.set(tabla, new Map());
    ids.get(tabla)!.set(local, resultado.rows[0].id);
  }

  try {
    await cliente.query('BEGIN');
    // Serializa dos cargas concurrentes sin bloquear las lecturas públicas.
    await cliente.query(`LOCK TABLE ${tablas.join(', ')} IN SHARE ROW EXCLUSIVE MODE`);
    const consulta = tablas.map(tabla => `EXISTS (SELECT 1 FROM ${tabla})`).join(' OR ');
    const { rows } = await cliente.query<{ ocupado: boolean }>(`SELECT ${consulta} AS ocupado`);
    if (rows[0].ocupado) {
      await cliente.query('ROLLBACK');
      return false;
    }

    for (const { id, ...fila } of datos.autores) await insertar('autores', id, fila);
    for (const tabla of referencias) {
      for (const { id, nombre } of datos[tabla]) await insertar(tabla, id, { nombre });
    }
    for (const { id, titulo, autor_id } of datos.obras) {
      await insertar('obras', id, { titulo, autor_id: resolver('autores', autor_id) });
    }
    for (const fila of datos.obra_categoria) {
      await cliente.query('INSERT INTO obra_categoria (obra_id, categoria_id) VALUES ($1, $2)',
        [resolver('obras', fila.obra_id), resolver('categorias', fila.categoria_id)]);
    }
    for (const { id, ...fila } of datos.ediciones) {
      await insertar('ediciones', id, {
        ...fila,
        obra_id: resolver('obras', fila.obra_id),
        idioma_id: resolver('idiomas', fila.idioma_id),
        editorial_id: resolver('editoriales', fila.editorial_id),
        encuadernacion_id: resolver('encuadernaciones', fila.encuadernacion_id),
      });
    }
    await cliente.query('COMMIT');
    return true;
  } catch (error) {
    await cliente.query('ROLLBACK');
    if (error instanceof Error && 'code' in error && error.code === '23505') {
      throw new Error('Conflicto de unicidad al cargar el catálogo', { cause: error });
    }
    throw error;
  } finally {
    cliente.release();
  }
}
