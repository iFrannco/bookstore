// Fragmentos fijos compartidos por los dos adaptadores PostgreSQL.
export const columnasLibro = `
  e.id, e.obra_id, o.titulo, e.titulo_alternativo, e.subtitulo, e.portada, e.precio, e.stock,
  concat_ws(' ', btrim(a.nombre), btrim(a.apellido)) AS autor,
  p.nombre AS editorial, enc.nombre AS encuadernacion`;

export const tablasLibro = `
  FROM ediciones e
  JOIN obras o ON o.id = e.obra_id
  JOIN autores a ON a.id = o.autor_id
  LEFT JOIN editoriales p ON p.id = e.editorial_id
  LEFT JOIN encuadernaciones enc ON enc.id = e.encuadernacion_id`;

export const visible = 'e.deleted_at IS NULL AND o.deleted_at IS NULL';
