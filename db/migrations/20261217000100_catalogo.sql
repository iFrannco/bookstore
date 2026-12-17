-- migrate:up
CREATE COLLATION nombre_sin_acentos (
  provider = icu, locale = 'und-u-ks-level1', deterministic = false
);

CREATE TABLE autores (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (nombre ~ '[^[:space:]]'),
  apellido TEXT CHECK (apellido ~ '[^[:space:]]'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE obras (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titulo TEXT NOT NULL CHECK (titulo ~ '[^[:space:]]'),
  autor_id INTEGER NOT NULL REFERENCES autores,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ
);

CREATE TABLE categorias (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (nombre ~ '[^[:space:]]'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE obra_categoria (
  obra_id INTEGER REFERENCES obras,
  categoria_id INTEGER REFERENCES categorias,
  PRIMARY KEY (obra_id, categoria_id)
);

CREATE TABLE editoriales (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (nombre ~ '[^[:space:]]'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE idiomas (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (nombre ~ '[^[:space:]]'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE encuadernaciones (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (nombre ~ '[^[:space:]]'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX categorias_nombre_unico ON categorias (btrim(nombre) COLLATE nombre_sin_acentos);
CREATE UNIQUE INDEX editoriales_nombre_unico ON editoriales (btrim(nombre) COLLATE nombre_sin_acentos);
CREATE UNIQUE INDEX idiomas_nombre_unico ON idiomas (btrim(nombre) COLLATE nombre_sin_acentos);
CREATE UNIQUE INDEX encuadernaciones_nombre_unico ON encuadernaciones (btrim(nombre) COLLATE nombre_sin_acentos);

CREATE FUNCTION isbn_valido(isbn TEXT) RETURNS BOOLEAN
LANGUAGE SQL IMMUTABLE STRICT AS $$
  SELECT CASE WHEN isbn ~ '^97[89][0-9]{10}$' THEN
    (SELECT sum(substr(isbn, i, 1)::int * (1 + (i + 1) % 2 * 2)) % 10 = 0
       FROM generate_series(1, 13) AS i)
  ELSE false END;
$$;

CREATE TABLE ediciones (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  obra_id INTEGER NOT NULL REFERENCES obras,
  titulo_alternativo TEXT CHECK (titulo_alternativo ~ '[^[:space:]]'),
  subtitulo TEXT CHECK (subtitulo ~ '[^[:space:]]'),
  isbn13 TEXT UNIQUE CHECK (isbn_valido(isbn13)),
  editorial_id INTEGER REFERENCES editoriales,
  idioma_id INTEGER NOT NULL REFERENCES idiomas,
  anio_publicacion INTEGER CHECK (anio_publicacion BETWEEN 1 AND 9999),
  cantidad_paginas INTEGER CHECK (cantidad_paginas > 0),
  encuadernacion_id INTEGER REFERENCES encuadernaciones,
  sinopsis TEXT CHECK (sinopsis ~ '[^[:space:]]'),
  peso_gramos INTEGER CHECK (peso_gramos > 0),
  portada TEXT CHECK (portada ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(avif|webp|png|jpe?g)$'),
  precio INTEGER CHECK (precio > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_obras_autor_id ON obras (autor_id);
CREATE INDEX idx_ediciones_obra_id ON ediciones (obra_id);
CREATE INDEX idx_obra_categoria_categoria_id ON obra_categoria (categoria_id);

CREATE FUNCTION actualizar_fecha() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER actualizar_autores BEFORE UPDATE ON autores FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_obras BEFORE UPDATE ON obras FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_categorias BEFORE UPDATE ON categorias FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_editoriales BEFORE UPDATE ON editoriales FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_idiomas BEFORE UPDATE ON idiomas FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_encuadernaciones BEFORE UPDATE ON encuadernaciones FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();
CREATE TRIGGER actualizar_ediciones BEFORE UPDATE ON ediciones FOR EACH ROW EXECUTE FUNCTION actualizar_fecha();

-- El bloqueo de la obra coordina altas y restauraciones con su posible retiro.
CREATE FUNCTION verificar_obra_activa() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM obras WHERE id = NEW.obra_id AND deleted_at IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La edición necesita una obra activa' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER obra_activa BEFORE INSERT OR UPDATE OF obra_id, deleted_at ON ediciones
FOR EACH ROW WHEN (NEW.deleted_at IS NULL) EXECUTE FUNCTION verificar_obra_activa();

CREATE FUNCTION verificar_retiro_obra() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM ediciones WHERE obra_id = OLD.id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'La obra todavía tiene ediciones activas' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER retiro_obra BEFORE UPDATE OF deleted_at ON obras
FOR EACH ROW WHEN (NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION verificar_retiro_obra();

-- migrate:down
DROP TABLE ediciones, obra_categoria, obras, categorias, autores, editoriales, idiomas, encuadernaciones;
DROP FUNCTION verificar_retiro_obra(), verificar_obra_activa(), actualizar_fecha(), isbn_valido(TEXT);
DROP COLLATION nombre_sin_acentos;
