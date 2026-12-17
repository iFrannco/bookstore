import { Pool } from 'pg';

let compartido: Pool | undefined;

export function obtenerPool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error('Falta configurar DATABASE_URL');
  if (!compartido) {
    compartido = new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 3000,
    });
    compartido.on('error', error => console.error('PostgreSQL perdió una conexión inactiva', error.message));
  }
  return compartido;
}
