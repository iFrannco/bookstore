import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtenerLibro } from './obtener.ts';

test('descarta IDs inválidos sin consultar y busca la ficha por el ID entero', async () => {
  const consultas: number[] = [];
  const fichas = { async buscarVisible(id: number) { consultas.push(id); return null; } };
  for (const valor of ['0', '', ' 1', '-2', '1.2', '2e1', '2147483648', '1;SELECT', '27']) {
    assert.equal(await obtenerLibro(valor, fichas, { urlPublica: async () => null }), null);
  }
  assert.deepEqual(consultas, [27]);
});
