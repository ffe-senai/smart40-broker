// Broker WebSocket da Estação SMART 4.0
// Central telefônica: autentica conexões, distribui telemetria e roteia comandos.
import http from 'node:http';
import { WebSocketServer } from 'ws';

const PORTA = Number(process.env.PORT) || 8080;

// Tokens aceitos. Em produção, defina TOKENS no ambiente (separados por vírgula).
const TOKENS_PADRAO = [
  'unidade1-agente',
  'unidade1-grupo1', 'unidade1-grupo2', 'unidade1-grupo3', 'unidade1-grupo4', 'unidade1-grupo5',
  'unidade2-agente',
  'unidade2-grupo1', 'unidade2-grupo2', 'unidade2-grupo3', 'unidade2-grupo4', 'unidade2-grupo5',
];
const TOKENS = new Set(
  (process.env.TOKENS ? process.env.TOKENS.split(',') : TOKENS_PADRAO)
    .map((t) => t.trim())
    .filter(Boolean),
);

// token -> socket. Uma conexão ativa por token.
const conexoes = new Map();

// "unidade1-grupo3" -> "unidade1"
const unidadeDoToken = (token) => token.split('-')[0];
const ehAgente = (token) => token.endsWith('-agente');
const aberto = (s) => s.readyState === 1;

// HTTP: health check para o Render e para pings externos (cron-job.org),
// que mantêm o plano gratuito acordado.
const servidor = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, conexoes: [...conexoes.keys()] }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ server: servidor });

wss.on('connection', (socket, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');

  // Porta fechada: sem token válido, a conexão morre aqui.
  if (!token || !TOKENS.has(token)) {
    socket.close(4001, 'Token inválido');
    return;
  }

  // Reconexão substitui a anterior.
  const anterior = conexoes.get(token);
  if (anterior && aberto(anterior)) {
    anterior.close(4002, 'Substituída por nova conexão');
  }
  conexoes.set(token, socket);

  const unidade = unidadeDoToken(token);
  socket.vivo = true;
  socket.on('pong', () => { socket.vivo = true; });
  console.log(`[conectado] ${token} (${unidade})`);

  socket.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // mensagem malformada é descartada silenciosamente
    }
    if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) return;

    // TELEMETRIA: do agente para todos os grupos da mesma unidade.
    if (ehAgente(token)) {
      const dados = JSON.stringify(msg);
      for (const [t, s] of conexoes) {
        if (t.startsWith(`${unidade}-grupo`) && aberto(s)) s.send(dados);
      }
      return;
    }

    // COMANDO: de um grupo para o agente da mesma unidade.
    const agente = conexoes.get(`${unidade}-agente`);
    if (agente && aberto(agente)) {
      agente.send(JSON.stringify({ ...msg, origem: token }));
    } else {
      socket.send(JSON.stringify({ tipo: 'erro', mensagem: 'Agente da bancada offline' }));
    }
  });

  socket.on('close', () => {
    // Só remove se ainda for a conexão ativa deste token.
    if (conexoes.get(token) === socket) conexoes.delete(token);
    console.log(`[desconectado] ${token}`);
  });

  socket.on('error', (err) => {
    console.error(`[erro] ${token}:`, err.message);
  });
});

// Heartbeat: derruba conexões mortas (sem pong) e mantém as vivas.
const heartbeat = setInterval(() => {
  for (const s of wss.clients) {
    if (!s.vivo) { s.terminate(); continue; }
    s.vivo = false;
    s.ping();
  }
}, 30000);
wss.on('close', () => clearInterval(heartbeat));

servidor.listen(PORTA, () => {
  console.log(`Broker ouvindo na porta ${PORTA}`);
});

export { servidor, wss };
