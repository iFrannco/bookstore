import { test } from 'node:test';
import assert from 'node:assert/strict';
import ejemplo from '../db/catalogo-ejemplo.json' with { type: 'json' };
import { referencias, validarEjemplo } from '../scripts/validar-ejemplo.ts';

test('admite homónimos, títulos repetidos y ediciones idénticas sin ISBN', () => {
  const datos = structuredClone(ejemplo);
  datos.autores.push({ ...datos.autores[0], id: 9 });
  datos.obras.push({ ...datos.obras[0], id: 9 });
  datos.ediciones.push({ ...datos.ediciones[3], id: 9 });
  assert.equal(validarEjemplo(datos).ediciones.filter(e => e.isbn13 === null).length, 2);
});

test('detecta conflictos de nombre ignorando acentos y mayúsculas en cada tabla', () => {
  for (const tabla of referencias) {
    const datos = structuredClone(ejemplo);
    datos[tabla] = [{ id: 1, nombre: ' Rústica ' }, { id: 2, nombre: 'rustica' }];
    assert.throws(() => validarEjemplo(datos), /Nombre duplicado/);
  }
});

test('convierte el ISBN antes de buscar duplicados', () => {
  const datos = structuredClone(ejemplo);
  datos.ediciones[5].isbn13 = '84-89846-86-3';
  assert.equal(validarEjemplo(datos).ediciones[5].isbn13, '9788489846869');
  datos.ediciones[1].isbn13 = '9788489846869';
  assert.throws(() => validarEjemplo(datos), /duplicado en ediciones.isbn13/);
  datos.ediciones[5].isbn13 = '84-89846-86-2';
  assert.throws(() => validarEjemplo(datos), /ISBN inválido/);
});

test('rechaza asociaciones huérfanas, referencias rotas, IDs y pares repetidos', () => {
  const datos = structuredClone(ejemplo);
  datos.ediciones[0].obra_id = 72;
  assert.throws(() => validarEjemplo(datos), /Referencia inexistente/);
  assert.throws(() => validarEjemplo({ ...ejemplo, categorias: [] }), /Referencia inexistente/);
  assert.throws(() => validarEjemplo({ ...ejemplo, obra_categoria: [...ejemplo.obra_categoria, ejemplo.obra_categoria[0]] }), /duplicado/);
  assert.throws(() => validarEjemplo({ ...ejemplo, autores: [...ejemplo.autores, ejemplo.autores[0]] }), /duplicado/);
});
