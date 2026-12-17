import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { fork, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { chromium } from 'playwright';
import datos from '../db/catalogo-ejemplo.json' with { type: 'json' };
import { cargarEjemplo } from '../scripts/cargar-ejemplo.ts';

function servidor(t: TestContext, url: string, directorio: string): Promise<string> {
  const hijo = fork(new URL('servidor.mjs', import.meta.url), {
    env: { ...process.env, DATABASE_URL: url, PORTADAS_DIR: directorio },
    execArgv: [],
    silent: true,
  });
  let errores = '';
  hijo.stderr?.on('data', mensaje => errores += mensaje);
  t.after(() => { hijo.kill(); });
  return new Promise((resolve, reject) => {
    hijo.once('message', mensaje => resolve(String(mensaje)));
    hijo.once('error', reject);
    hijo.once('exit', () => reject(new Error(errores || 'Falló el arranque del servidor')));
  });
}

const cantidades = {
  autores: 5, obras: 5, ediciones: 6, editoriales: 2,
  idiomas: 1, encuadernaciones: 3, categorias: 3, obra_categoria: 7,
};
const tablas = Object.keys(cantidades) as (keyof typeof cantidades)[];
async function comprobarCantidades(pool: Pool, vacio = false) {
  for (const tabla of tablas) {
    const { rows } = await pool.query(`SELECT count(*)::int AS total FROM ${tabla}`);
    assert.equal(rows[0].total, vacio ? 0 : cantidades[tabla], tabla);
  }
}

test('PostgreSQL y catálogo público', { timeout: 90000 }, async t => {
  const base = new URL(process.env.DATABASE_URL!);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Usá una base local de prueba');
  const esquema = 'prueba_' + randomUUID().replaceAll('-', '');
  const migraciones = new URL(base);
  migraciones.searchParams.set('search_path', esquema);
  const dbmate = (comando: string) => execFileSync('npx', ['dbmate', comando], {
    env: { ...process.env, DATABASE_URL: migraciones.href, DBMATE_NO_DUMP_SCHEMA: 'true' },
    encoding: 'utf8',
  });

  const conexion = new URL(base);
  conexion.searchParams.set('options', '-c search_path=' + esquema);
  const pool = new Pool({ connectionString: conexion.href });
  const directorio = await mkdtemp(join(tmpdir(), 'portadas-'));
  t.after(async () => {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
    } finally {
      await pool.end();
      await rm(directorio, { recursive: true, force: true });
    }
  });

  dbmate('migrate');
  dbmate('migrate');
  const estado = dbmate('status');
  assert.match(estado, /Applied:\s+1\b/);
  assert.match(estado, /Pending:\s+0\b/);
  assert.equal((await pool.query('SELECT current_schema()')).rows[0].current_schema, esquema);
  assert.equal((await pool.query('SELECT * FROM schema_migrations')).rowCount, 1);
  await comprobarCantidades(pool, true);
  const origen = await servidor(t, conexion.href, directorio);
  const pedir = (ruta: string) => fetch(origen + ruta, { redirect: 'manual' });
  const vacio = await pedir('/');
  assert.equal(vacio.status, 200);
  assert.match(await vacio.text(), /Todavía no hay libros/);

  await t.test('un fallo en la última edición revierte la carga completa', async () => {
    await pool.query('ALTER TABLE ediciones ADD CONSTRAINT falla_final CHECK (precio <> 49000)');
    await assert.rejects(cargarEjemplo(pool, datos), { code: '23514' });
    await comprobarCantidades(pool, true);
    await pool.query('ALTER TABLE ediciones DROP CONSTRAINT falla_final');
  });

  // La carga fallida avanzó las secuencias. Los ID locales ya no coinciden con los de PostgreSQL.
  assert.equal(await cargarEjemplo(pool, datos), true);
  await comprobarCantidades(pool);
  const ediciones = (await pool.query('SELECT * FROM ediciones ORDER BY id')).rows;
  const [agnes, cuentos, cumbres, herbario, rustica, dura] = ediciones;
  assert.notEqual(agnes.id, datos.ediciones[0].id);
  assert.equal(dura.obra_id, rustica.obra_id);

  await t.test('fechas, tres índices completos de relaciones e integridad', async () => {
    const indices = await pool.query(`
      SELECT indexrelid::regclass::text AS nombre, indpred IS NULL AS completo
        FROM pg_index JOIN pg_class ON pg_class.oid = indrelid
        WHERE relnamespace = current_schema()::regnamespace AND NOT indisunique ORDER BY nombre`);
    assert.deepEqual(indices.rows.map(i => i.nombre),
      ['idx_ediciones_obra_id', 'idx_obra_categoria_categoria_id', 'idx_obras_autor_id']);
    assert.ok(indices.rows.every(i => i.completo));

    for (const tabla of tablas.filter(t => t !== 'obra_categoria')) {
      const campo = tabla === 'ediciones' ? 'stock' : tabla === 'obras' ? 'titulo' : 'nombre';
      const anterior = (await pool.query(`SELECT * FROM ${tabla} LIMIT 1`)).rows[0];
      const actual = (await pool.query(`UPDATE ${tabla} SET ${campo} = ${campo} WHERE id = $1 RETURNING *`,
        [anterior.id])).rows[0];
      assert.deepEqual(actual.created_at, anterior.created_at);
      assert.ok(actual.updated_at > anterior.updated_at);
    }
    for (const [tabla, nombre] of [['encuadernaciones', 'rustica'], ['categorias', ' CLASICOS '],
      ['idiomas', 'ESPANOL'], ['editoriales', 'emece']]) {
      await assert.rejects(pool.query(`INSERT INTO ${tabla} (nombre) VALUES ($1)`, [nombre]), { code: '23505' });
    }
    for (const [columna, valor] of Object.entries({
      precio: 0, stock: -1, peso_gramos: 0, cantidad_paginas: -1, anio_publicacion: 10000,
      titulo_alternativo: '   ', subtitulo: '\t', sinopsis: '', isbn13: '9788489846861', portada: '../imagen.jpg',
    })) {
      await assert.rejects(pool.query(`UPDATE ediciones SET ${columna} = $1 WHERE id = $2`, [valor, agnes.id]),
        { code: '23514' });
    }
    await assert.rejects(pool.query("INSERT INTO autores (nombre) VALUES ('  ')"), { code: '23514' });
    await assert.rejects(pool.query("UPDATE ediciones SET isbn13 = '0000000000000'"), { code: '23514' });
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query("INSERT INTO autores (nombre, apellido) VALUES ('Anne', 'Brontë')");
      await cliente.query("INSERT INTO obras (autor_id,titulo) SELECT autor_id,titulo FROM obras LIMIT 1");
      const duplicadas = await cliente.query(`
        INSERT INTO ediciones (obra_id, idioma_id) VALUES ($1,$2), ($1,$2) RETURNING stock, isbn13`,
        [agnes.obra_id, agnes.idioma_id]);
      assert.deepEqual(duplicadas.rows, [{ stock: 0, isbn13: null }, { stock: 0, isbn13: null }]);
      await cliente.query('DELETE FROM obra_categoria WHERE obra_id = $1', [cuentos.obra_id]);
      assert.equal((await cliente.query('SELECT * FROM obra_categoria WHERE obra_id = $1', [cuentos.obra_id])).rowCount, 0);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
  });

  const browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' });
  t.after(() => browser.close());
  const pagina = await browser.newPage({ baseURL: origen });
  const texto = () => pagina.locator('main').innerText();
  const sinDesborde = async () => {
    await pagina.evaluate(() => document.fonts.ready);
    assert.ok(await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.ok(await pagina.locator('.marco span').evaluateAll(elementos =>
      elementos.every(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().width > 0)));
  };
  const jane = (id: number) => `/libros/${id}/jane-eyre`;

  await t.test('seis tarjetas legibles, precios, disponibilidad y navegación por teclado', async () => {
    await pagina.goto('/');
    assert.equal(await pagina.locator('article').count(), 6);
    assert.equal(await pagina.getByText('Sin stock', { exact: true }).count(), 2);
    assert.equal(await pagina.getByText('Disponible', { exact: true }).count(), 4);
    assert.deepEqual(await pagina.locator('h2').allTextContents(),
      ['Agnes Grey', 'Cuentos de la selva', 'Cumbres borrascosas', 'Herbario de lluvia', 'Jane Eyre', 'Jane Eyre']);
    assert.equal(await pagina.locator('.cubierta').count(), 6);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await pagina.setViewportSize({ width, height: 900 });
      await sinDesborde();
    }
    for (const destino of ['#contenido', '/', '/', '/acerca-de', '/contacto', `/libros/${agnes.id}/agnes-grey`]) {
      await pagina.keyboard.press('Tab');
      assert.equal(await pagina.locator(':focus').getAttribute('href'), destino);
      assert.ok(await pagina.locator(':focus').evaluate(el => parseFloat(getComputedStyle(el).outlineWidth) >= 2));
    }
    await Promise.all([pagina.waitForURL('**/agnes-grey'), pagina.keyboard.press('Enter')]);
    assert.match(await texto(), /\$28\.000/);
    await pagina.getByRole('link', { name: 'Volver al catálogo' }).click();
    assert.equal(pagina.url(), origen + '/');
    await pagina.getByRole('link', { name: 'Acerca de' }).click();
    assert.equal(pagina.url(), origen + '/acerca-de');
    await pagina.getByRole('navigation').getByText('Contacto').click();
    assert.equal(await pagina.locator('main a').getAttribute('href'), 'mailto:libreria@example.com');
    assert.match(await texto(), /de ejemplo/);
  });

  await t.test('fichas de una misma obra, categorías y campos opcionales', async () => {
    await pagina.goto('/');
    const enlaces = await pagina.locator('article a').evaluateAll(lista => lista.map(a => a.getAttribute('href')));
    assert.deepEqual(enlaces.slice(-2), [jane(rustica.id), jane(dura.id)]);
    for (const [edicion, valores] of [
      [rustica, ['9788490651933', 'Rústica', '694', 'Disponible', '$35.000']],
      [dura, ['9788489846869', 'Tapa dura con sobrecubierta', '696', 'Sin stock', '$49.000']],
    ] as const) {
      assert.equal((await pagina.goto(jane(edicion.id)))?.status(), 200);
      const ficha = await texto();
      for (const valor of valores) assert.ok(ficha.includes(valor), valor);
      assert.equal(await pagina.locator('dd').last().innerText(), String(edicion.id));
      await sinDesborde();
    }
    await pagina.goto(enlaces[1]!);
    assert.match(await texto(), /Clásicos, Cuentos/);
    await pagina.goto(enlaces[3]!);
    assert.equal(await pagina.locator('h1').innerText(), 'Herbario de lluvia');
    const contenido = await texto();
    assert.match(contenido, /Apuntes del litoral/);
    assert.match(contenido, /Consultar precio/);
    assert.match(contenido, /180 g/);
    assert.doesNotMatch(contenido, /null|undefined|ISBN|Categorías|Editorial|Encuadernación|Sinopsis/);
    assert.ok(!(await pagina.content()).includes(directorio));
    assert.ok(!(await pagina.content()).includes(base.password || 'postgres://'));
  });

  await t.test('cambios visibles al recargar, título heredado, enlace anterior y título largo', async () => {
    const url = `/libros/${herbario.id}/herbario-de-lluvia`;
    await pool.query('UPDATE ediciones SET titulo_alternativo = NULL, precio = 12500 WHERE id = $1', [herbario.id]);
    const respuesta = await pedir(url);
    assert.equal(respuesta.status, 302);
    assert.equal(respuesta.headers.get('location'), `/libros/${herbario.id}/el-herbario-de-la-lluvia`);
    await pagina.goto(url);
    assert.equal(await pagina.locator('h1').innerText(), 'El herbario de la lluvia');
    assert.match(await texto(), /\$12\.500/);
    const largo = 'Las historias de los viajeros que cruzaron el océano para conocer las plantas del litoral';
    await pool.query('UPDATE ediciones SET titulo_alternativo = $1 WHERE id = $2', [largo, herbario.id]);
    await pagina.reload();
    assert.equal(await pagina.locator('h1').innerText(), largo);
    for (const width of [320, 1440]) {
      await pagina.setViewportSize({ width, height: 900 });
      await sinDesborde();
      await pagina.goto('/');
      assert.ok((await texto()).includes(largo));
      await sinDesborde();
      await pagina.goto(url);
    }
    await pool.query('UPDATE ediciones SET titulo_alternativo = $1 WHERE id = $2', ['雨の本', herbario.id]);
    assert.equal((await pagina.reload())?.status(), 200);
    assert.equal(await pagina.locator('h1').innerText(), '雨の本');
    assert.ok(pagina.url().endsWith('/' + encodeURIComponent('雨の本')));
  });

  await t.test('imagen local, ausencia de archivo y rechazo de enlaces simbólicos', async () => {
    const archivo = randomUUID() + '.png';
    const enlace = randomUUID() + '.png';
    const imagen = await pagina.locator('.cubierta').screenshot();
    await writeFile(join(directorio, archivo), imagen);
    await symlink(join(directorio, archivo), join(directorio, enlace));
    await pool.query('UPDATE ediciones SET portada = $1 WHERE id = $2', [archivo, agnes.id]);
    await pagina.goto('/');
    const portada = pagina.locator('article img');
    assert.equal(await portada.getAttribute('src'), '/portadas/' + archivo);
    assert.ok(await portada.evaluate(el => (el as HTMLImageElement).naturalWidth > 0));
    const respuesta = await pedir('/portadas/' + archivo);
    assert.equal(respuesta.headers.get('content-type'), 'image/png');
    assert.ok(imagen.equals(new Uint8Array(await respuesta.arrayBuffer())));
    for (const nombre of [enlace, 'foto.png', randomUUID() + '.png', '..%2F' + archivo]) {
      assert.equal((await pedir('/portadas/' + nombre)).status, 404);
    }
    await rm(join(directorio, archivo));
    await pagina.reload();
    assert.equal(await pagina.locator('.cubierta').count(), 6);
  });

  await t.test('retiro, 404, reserva de ISBN, restauración y segunda carga sin cambios', async () => {
    for (const ruta of ['/libros/2147483647/ausente', '/libros/0/invalido', '/libros/42xyz/invalido']) {
      assert.equal((await pedir(ruta)).status, 404);
    }
    await pool.query('UPDATE ediciones SET deleted_at = now() WHERE id = $1', [rustica.id]);
    assert.equal((await pedir(jane(rustica.id))).status, 404);
    assert.equal((await pedir(`/libros/${rustica.id}/viejo`)).status, 404);
    assert.equal((await pedir(jane(dura.id))).status, 200);
    await pagina.goto('/');
    assert.equal(await pagina.locator('article').count(), 5);
    await assert.rejects(pool.query('UPDATE ediciones SET isbn13 = $1 WHERE id = $2', [rustica.isbn13, herbario.id]),
      { code: '23505' });
    await assert.rejects(pool.query('UPDATE obras SET deleted_at = now() WHERE id = $1', [dura.obra_id]), { code: '23514' });
    assert.equal(await cargarEjemplo(pool, datos), false);
    await comprobarCantidades(pool);
    assert.equal((await pedir(jane(rustica.id))).status, 404);
    assert.equal((await pool.query('SELECT precio FROM ediciones WHERE id = $1', [herbario.id])).rows[0].precio, 12500);

    await pool.query('UPDATE ediciones SET deleted_at = now() WHERE id = $1', [dura.id]);
    await pool.query('UPDATE obras SET deleted_at = now() WHERE id = $1', [dura.obra_id]);
    await assert.rejects(pool.query('UPDATE ediciones SET deleted_at = NULL WHERE id = $1', [rustica.id]), { code: '23503' });
    await assert.rejects(pool.query('INSERT INTO ediciones (obra_id, idioma_id) VALUES ($1, $2)', [dura.obra_id, dura.idioma_id]),
      { code: '23503' });
    await pool.query('UPDATE obras SET deleted_at = NULL WHERE id = $1', [dura.obra_id]);
    assert.equal((await pedir(jane(dura.id))).status, 404);
    await pool.query('UPDATE ediciones SET deleted_at = NULL WHERE id = $1', [rustica.id]);
    assert.equal((await pedir(jane(rustica.id))).status, 200);
    await pool.query('UPDATE ediciones SET deleted_at = now() WHERE id = $1', [cuentos.id]);
    await assert.rejects(pool.query('DELETE FROM editoriales WHERE id = $1', [cuentos.editorial_id]), { code: '23503' });
    assert.equal((await pedir(`/libros/${cumbres.id}/cumbres-borrascosas`)).status, 200);
  });

  await t.test('conexión fallida devuelve 503, las páginas informativas siguen disponibles', async t => {
    const caido = await servidor(t, 'postgres://127.0.0.1:1/inaccesible?sslmode=disable', directorio);
    for (const ruta of ['/', jane(dura.id)]) {
      const respuesta = await fetch(caido + ruta);
      assert.equal(respuesta.status, 503);
      assert.match(await respuesta.text(), /Volvé a intentarlo/);
    }
    assert.equal((await fetch(caido + '/contacto')).status, 200);
  });
});
