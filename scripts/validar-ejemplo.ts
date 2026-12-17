import { z } from 'zod';
import { autor, edicion, id, obra, texto } from '../src/modules/catalogo/domain/modelo.ts';

const referencia = z.strictObject({ id, nombre: texto });
const catalogo = z.strictObject({
  autores: z.array(autor.extend({ id })),
  obras: z.array(obra.extend({ id })),
  categorias: z.array(referencia),
  editoriales: z.array(referencia),
  idiomas: z.array(referencia),
  encuadernaciones: z.array(referencia),
  obra_categoria: z.array(z.strictObject({ obra_id: id, categoria_id: id })),
  ediciones: z.array(edicion.extend({ id })),
});

export const referencias = ['categorias', 'editoriales', 'idiomas', 'encuadernaciones'] as const;
const comparar = new Intl.Collator('und', { sensitivity: 'base' }).compare;

function verificarUnicos(valores: (string | number)[], campo: string) {
  if (new Set(valores).size !== valores.length) throw new Error(`Valor duplicado en ${campo}`);
}

export function validarEjemplo(entrada: unknown) {
  const datos = catalogo.parse(entrada);
  const tablas = ['autores', 'obras', 'ediciones', ...referencias] as const;
  for (const tabla of tablas) {
    verificarUnicos(datos[tabla].map(fila => fila.id), tabla + '.id');
  }
  for (const tabla of referencias) {
    const nombres = datos[tabla].map(fila => fila.nombre).sort(comparar);
    for (let i = 1; i < nombres.length; i++) {
      if (comparar(nombres[i - 1], nombres[i]) === 0) {
        throw new Error(`Nombre duplicado en ${tabla}: ${nombres[i]}`);
      }
    }
  }
  verificarUnicos(datos.ediciones.flatMap(e => e.isbn13 ?? []), 'ediciones.isbn13');
  verificarUnicos(datos.obra_categoria.map(f => `${f.obra_id}/${f.categoria_id}`), 'obra_categoria');

  function exigir(tabla: typeof tablas[number], valor: number | null) {
    if (valor !== null && !datos[tabla].some(fila => fila.id === valor)) {
      throw new Error(`Referencia inexistente en ${tabla}: ${valor}`);
    }
  }
  for (const fila of datos.obras) exigir('autores', fila.autor_id);
  for (const fila of datos.obra_categoria) {
    exigir('obras', fila.obra_id);
    exigir('categorias', fila.categoria_id);
  }
  for (const fila of datos.ediciones) {
    exigir('obras', fila.obra_id);
    exigir('idiomas', fila.idioma_id);
    exigir('editoriales', fila.editorial_id);
    exigir('encuadernaciones', fila.encuadernacion_id);
  }
  return datos;
}
