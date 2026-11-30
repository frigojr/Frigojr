// Encaminha o login do Firebase (/__/auth/* e /__/firebase/*) do sistema de pedidos
// para o projeto bvsul-pedidos, para que o login aconteça no próprio frigojr.com.br.
const ORIGEM = 'https://bvsul-pedidos-516c7.firebaseapp.com';
export async function onRequest({ request }) {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
  const r = await fetch(ORIGEM + url.pathname + url.search, init);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
}
