import { readFile } from 'node:fs/promises';
import { obtenerPool } from '../src/server/db/pool.ts';
import { cargarEjemplo } from './cargar-ejemplo.ts';

const pool = obtenerPool();
try {
  const archivo = new URL('../db/catalogo-ejemplo.json', import.meta.url);
  const cargado = await cargarEjemplo(pool, JSON.parse(await readFile(archivo, 'utf8')));
  console.log(cargado ? 'Catálogo de ejemplo cargado.' : 'Ya hay datos. Se conservó el catálogo sin cambios.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
