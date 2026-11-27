# SMART 4.0 — Broker WebSocket

Central de mensagens da Estação SMART 4.0. Autentica conexões, distribui a telemetria do agente local para os grupos da unidade e roteia os comandos dos grupos para o agente.

## Rodar localmente

```bash
npm install
npm start
```

Conecte em `ws://localhost:8080/?token=<token>`.

## Tokens

O formato é `<unidade>-agente` ou `<unidade>-grupoN`. Defina a variável de ambiente `TOKENS` com a lista separada por vírgula; sem ela, o broker usa a lista padrão (`unidade1`/`unidade2`, agente + grupos 1–5).

## Mensagens

| Origem | Destino | Conteúdo |
|---|---|---|
| `*-agente` | todos os `*-grupoN` da mesma unidade | JSON repassado sem alteração |
| `*-grupoN` | `*-agente` da mesma unidade | JSON + campo `origem` com o token do grupo |

Se o agente estiver offline, o grupo recebe `{ "tipo": "erro", "mensagem": "Agente da bancada offline" }`. Mensagens que não são objeto JSON são descartadas.

Códigos de fechamento: `4001` token inválido, `4002` substituída por nova conexão com o mesmo token.

## Health check

`GET /health` retorna `{ ok: true, conexoes: [...] }`. Use no Render e num ping externo (cron-job.org, a cada 10 min) para evitar a hibernação do plano gratuito.

## Deploy no Render

1. Web Service apontando para este repositório.
2. Build Command: `npm install`
3. Start Command: `npm start`
4. `PORT` é injetada pelo Render; defina `TOKENS` em Environment.

## Testes

```bash
npm test
```
