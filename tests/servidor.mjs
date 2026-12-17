// Cada proceso usa su propia conexión, incluso el que simula la caída de la base.
import { createServer } from 'node:http';

process.env.ASTRO_NODE_AUTOSTART = 'disabled';
const { handler } = await import(new URL('../dist/server/entry.mjs', import.meta.url).href);
const servidor = createServer(handler);
servidor.listen(0, '127.0.0.1', () => {
  process.send?.('http://127.0.0.1:' + servidor.address().port);
});
