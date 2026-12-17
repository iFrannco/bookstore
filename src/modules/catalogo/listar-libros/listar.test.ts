import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listarLibros } from './listar.ts';

test('una sola lectura, mismo slug y valores comerciales por edición', async () => {
  const comun = {
    obra_id: 11, titulo: 'Jane Eyre', titulo_alternativo: null, subtitulo: null,
    autor: 'Charlotte Brontë', editorial: null, encuadernacion: null, portada: null,
  };
  let lecturas = 0;
  const libros = await listarLibros({
    async listarVisibles() {
      lecturas++;
      return [
        { ...comun, id: 23, precio: 35000, stock: 0 },
        { ...comun, id: 42, precio: null, stock: 1 },
      ];
    },
  }, { urlPublica: async () => assert.fail('No hay archivos que consultar') });
  assert.equal(lecturas, 1);
  assert.deepEqual(libros.map(l => [l.url, l.precio, l.disponible]), [
    ['/libros/23/jane-eyre', '$35.000', false],
    ['/libros/42/jane-eyre', 'Consultar precio', true],
  ]);
});
