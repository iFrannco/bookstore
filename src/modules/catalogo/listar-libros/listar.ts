import type { Resumen } from '../domain/libro.ts';
import { conPortada, type Portadas } from '../portadas/portadas.ts';

export interface LecturaCatalogo {
  listarVisibles(): Promise<Resumen[]>;
}

export async function listarLibros(catalogo: LecturaCatalogo, portadas: Portadas) {
  const ediciones = await catalogo.listarVisibles();
  return Promise.all(ediciones.map(entrada => conPortada(entrada, portadas)));
}
