import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarISBN } from './isbn.ts';
import { autor, edicion, obra } from './modelo.ts';
import { slugDe, tituloVisible } from './libro.ts';

const minima = { obra_id: 1, idioma_id: 1 };

test('ISBN-10, X, separadores e ISBN-13 con ambos prefijos', () => {
  assert.equal(normalizarISBN('84-89846-86-3'), '9788489846869');
  assert.equal(normalizarISBN(' 0 8044-2957-X '), '9780804429573');
  assert.equal(normalizarISBN('979-10-90636-07-1'), '9791090636071');
  assert.equal(normalizarISBN('978 84 89846 86 9'), '9788489846869');
  for (const valor of ['9788489846861', '84-89846-86-4', '1X12345678', '1234', '4006381333931', '---']) {
    assert.throws(() => normalizarISBN(valor), /ISBN inválido/);
  }
});

test('normaliza campos obligatorios y opcionales antes de elegir título', () => {
  assert.deepEqual(autor.parse({ nombre: ' Narela  ', apellido: ' \t ' }), { nombre: 'Narela', apellido: null });
  assert.throws(() => obra.parse({ titulo: '\n \t', autor_id: 1 }));
  assert.throws(() => autor.parse({ nombre: '' }));
  const fila = edicion.parse({ ...minima, titulo_alternativo: '  ', isbn13: ' ', subtitulo: '\n' });
  assert.equal(fila.isbn13, null);
  assert.equal(fila.subtitulo, null);
  assert.equal(fila.stock, 0);
  assert.equal(tituloVisible({ ...fila, titulo: '  Título original ' }), 'Título original');
  assert.equal(tituloVisible({ titulo: 'Original', titulo_alternativo: '  Alternativo ' }), 'Alternativo');
  assert.equal(slugDe('  ¡Café, té & poesía!  '), 'cafe-te-poesia');
  assert.equal(slugDe('...'), 'libro');
});

test('valida los enteros y el año móvil, permite precio pendiente y stock cero', () => {
  const limite = new Date().getFullYear() + 1;
  for (const invalido of [
    { stock: -1 }, { stock: null }, { precio: 0 }, { precio: 2.5 }, { precio: 2147483648 },
    { cantidad_paginas: 0 }, { peso_gramos: -1 }, { anio_publicacion: limite + 1 },
    { anio_publicacion: 0 }, { editorial_id: 0 }, { idioma_id: null },
  ]) assert.throws(() => edicion.parse({ ...minima, ...invalido }));
  assert.equal(edicion.parse({ ...minima, anio_publicacion: limite, stock: 0 }).precio, null);
});

test('sólo admite nombres UUID con extensiones de imagen permitidas', () => {
  const portada = 'e6663ab1-a088-4b6d-a803-1a65163d8fe7.webp';
  assert.equal(edicion.parse({ ...minima, portada }).portada, portada);
  for (const archivo of ['foto.png', '../' + portada, '/' + portada, portada + '.svg', portada + '.png']) {
    assert.throws(() => edicion.parse({ ...minima, portada: archivo }));
  }
});
