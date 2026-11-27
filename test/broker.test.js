import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';

process.env.PORT = '0';
const { servidor, wss } = await import('../server.js');
if (!servidor.listening) await once(servidor, 'listening');
const base = `ws://127.0.0.1:${servidor.address().port}`;

after(() => { wss.close(); servidor.close(); });

const conectar = async (token) => {
  const ws = new WebSocket(`${base}/?token=${token}`);
  await once(ws, 'open');
  return ws;
};
const proxima = (ws) => once(ws, 'message').then(([d]) => JSON.parse(d));

test('rejeita token inválido com 4001', async () => {
  const ws = new WebSocket(`${base}/?token=hacker`);
  const [code] = await once(ws, 'close');
  assert.equal(code, 4001);
});

test('telemetria vai só para grupos da mesma unidade', async () => {
  const agente = await conectar('unidade1-agente');
  const g1 = await conectar('unidade1-grupo1');
  const outro = await conectar('unidade2-grupo1');
  let vazou = false;
  outro.on('message', () => { vazou = true; });
  const chegou = proxima(g1);
  agente.send(JSON.stringify({ tipo: 'telemetria', valor: 42 }));
  assert.deepEqual(await chegou, { tipo: 'telemetria', valor: 42 });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(vazou, false);
  for (const s of [agente, g1, outro]) s.close();
});

test('comando vai para o agente com origem', async () => {
  const agente = await conectar('unidade1-agente');
  const g3 = await conectar('unidade1-grupo3');
  const chegou = proxima(agente);
  g3.send(JSON.stringify({ tipo: 'comando', tag: 'START', valor: true }));
  assert.deepEqual(await chegou, { tipo: 'comando', tag: 'START', valor: true, origem: 'unidade1-grupo3' });
  agente.close(); g3.close();
});

test('comando sem agente retorna erro', async () => {
  const g = await conectar('unidade2-grupo2');
  const resp = proxima(g);
  g.send(JSON.stringify({ tipo: 'comando' }));
  assert.deepEqual(await resp, { tipo: 'erro', mensagem: 'Agente da bancada offline' });
  g.close();
});

test('reconexão substitui a anterior com 4002', async () => {
  const a = await conectar('unidade1-grupo5');
  const fechou = once(a, 'close');
  const b = await conectar('unidade1-grupo5');
  const [code] = await fechou;
  assert.equal(code, 4002);
  b.close();
});

test('health check HTTP', async () => {
  const r = await fetch(`http://127.0.0.1:${servidor.address().port}/health`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
});
