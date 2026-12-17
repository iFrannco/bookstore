# Librería

Catálogo público de libros físicos nuevos en Astro, TypeScript y PostgreSQL. El listado y las fichas se renderizan en el servidor en cada visita. La aplicación no necesita el JSON para funcionar una vez cargados los ejemplos.

## Arranque local desde cero

Usá Node.js 22.23.4 o posterior, npm y PostgreSQL con ICU y codificación UTF-8. La implementación se probó con Node.js 26 y PostgreSQL 18.

### Opción A · Instancia local incluida en el flujo de desarrollo

En Linux, comprobá que `initdb`, `pg_ctl`, `psql`, `createdb`, Bash y OpenSSL estén en el `PATH`. Ejecutá estos comandos como usuario normal desde la raíz del proyecto, sin crear un archivo `.env` previamente.

```sh
npm ci
npm run db:start
npx dbmate migrate
npx dbmate status
npm run seed
npm run dev
```

Abrí la dirección que imprime Astro, normalmente [localhost:4321](http://localhost:4321). Podés detener el servidor con `npx astro dev stop` si se inició en segundo plano. Para detener PostgreSQL usá `npm run db:stop`. Al retomar, alcanza con `npm run db:start` y `npm run dev`.

El comando `db:start` prepara una instancia aislada que escucha en `127.0.0.1:55432`, crea el rol y la base `libreria` y guarda una clave aleatoria en el archivo privado `.env`. Conservá ese archivo. Los datos, el registro del servidor y las portadas persisten en `$XDG_DATA_HOME/libreria` o, por defecto, `~/.local/share/libreria`. El comando no modifica los servicios del sistema.

### Opción B · PostgreSQL local ya instalado y en ejecución

Si ya tenés un servidor y un rol con permiso de creación de bases, usá esta opción desde un checkout nuevo.

```sh
npm ci
createdb -E UTF8 -T template0 libreria
mkdir -p "$HOME/.local/share/libreria/portadas"
cp .env.example .env
```

En `.env`, configurá `DATABASE_URL` con la URL de conexión del propietario de la base y `PORTADAS_DIR` con la ruta absoluta del directorio de portadas fuera del proyecto. Mantené `DBMATE_NO_DUMP_SCHEMA=true` para prescindir del volcado automático de esquema. No subas `.env` a Git.

```sh
npx dbmate migrate
npx dbmate status
npm run seed
npm run dev
```

## Migraciones y ejemplos

Las migraciones de [db/migrations](db/migrations) dejan vacías las ocho tablas del catálogo. La tabla técnica `schema_migrations` registra las versiones aplicadas. Para evolucionar una base compartida, agregá otra migración con `npx dbmate new nombre_del_cambio` y conservá las ya aplicadas.

La carga de desarrollo valida [catalogo-ejemplo.json](db/catalogo-ejemplo.json), convierte ISBN-10 y verifica duplicados y referencias antes de insertar. Usa una transacción, un solo cliente y los ID que devuelve PostgreSQL. Si alguna tabla tiene datos, conserva todo el catálogo, incluidas las correcciones y las ediciones retiradas. Al cargar desde cero quedan 5 autores, 5 obras, 6 ediciones, 2 editoriales, 1 idioma, 3 encuadernaciones, 3 categorías y 7 asociaciones. Los precios y las existencias son simulados.

## De PostgreSQL a la ficha

1. El frontmatter de `src/pages/libros/[id]/[slug].astro` llama a `obtenerLibro`. El caso de uso valida el ID y consulta el puerto de lectura.
2. El adaptador de `obtener-libro/postgres.ts` envía la consulta y el ID por separado al pool de `pg`. Comprueba que la edición y la obra estén activas. Conserva las relaciones opcionales y reúne las categorías en un arreglo.
3. El dominio elige el título visible y calcula el slug, el precio y la disponibilidad. El adaptador de portadas comprueba el archivo local. La página devuelve 404 si no existe una edición visible, redirige un slug antiguo a la ruta actual o renderiza `FichaLibro.astro`. Una falla de conexión devuelve 503.
4. El listado usa una sola consulta para todas las tarjetas y comparte las reglas de presentación con la ficha.

La colación ICU de los índices únicos ignora mayúsculas y acentos. Los disparadores actualizan las fechas y protegen la relación entre obras y ediciones activas. Las portadas locales admiten nombres UUID con extensión JPG, JPEG, PNG, WebP o AVIF. Si falta el archivo, se genera una cubierta tipográfica con un grabado y un color estables por obra.

## Verificación

```sh
npm run check
npm test
npm run test:acceptance
```

Las pruebas unitarias no necesitan PostgreSQL. Las de aceptación requieren la base local en ejecución y Google Chrome o el Chromium de Playwright, que se puede instalar con `npx playwright install chromium`. El rol debe poder crear esquemas. El comando compila el proyecto, crea un esquema aleatorio en la misma base local y lo elimina al finalizar. Usa servidores temporales en la interfaz local y un directorio temporal para las imágenes.

Se verifican la doble migración, la carga transaccional y su repetición, las restricciones, los índices, las fechas, la visibilidad y la reserva del ISBN. Las pruebas de navegador cubren las dos ediciones de Jane Eyre, campos ausentes, enlaces, teclado, tamaños de pantalla, portadas locales y tipográficas, cambios de título, catálogo vacío y errores HTTP.

Para compilar y ejecutar la versión de servidor por separado, usá `npm run build` y luego `npm start`. La versión de `css-what` está fijada en `package.json` para incorporar las correcciones de seguridad de la dependencia indirecta de SVGO.

Esta entrega se limita al catálogo público y las páginas informativas. Los textos de presentación y contacto son de ejemplo. La gestión de datos, búsqueda, ventas y publicación en producción quedan fuera de esta etapa.
