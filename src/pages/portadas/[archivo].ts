import type { APIRoute } from 'astro';
import { leerPortada } from '../../modules/catalogo/portadas/local.ts';

export const GET: APIRoute = async ({ params }) => {
  const imagen = await leerPortada(params.archivo ?? '');
  if (!imagen) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(imagen.datos), {
    headers: {
      'Content-Type': imagen.tipo,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
