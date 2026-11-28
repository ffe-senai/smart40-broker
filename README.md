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

## Deploy no Render (CI/CD)

O workflow [`ci.yaml`](.github/workflows/ci.yaml) roda os testes a cada push e PR. O [`render.yaml`](render.yaml) configura o Render para publicar a `main` **só depois que o CI passa** (`autoDeployTrigger: checksPass`).

Configuração, uma vez só:

1. Entre no [Render](https://render.com) com a conta do GitHub e dê acesso ao repositório `ffe-senai/smart40-broker`.
2. **New → Blueprint** e escolha este repositório. O Render lê o `render.yaml`.
3. Preencha `TOKENS` com a lista de tokens separados por vírgula (ex.: `unidade1-agente,unidade1-grupo1,...`).
4. Confirme. A URL fica `wss://smart40-broker.onrender.com` (ou com um sufixo, se o nome estiver em uso).

Depois disso, todo merge na `main` com o CI verde é publicado sozinho. Não há token do Render guardado no GitHub.

Plano gratuito: o serviço hiberna após 15 min sem tráfego e a primeira conexão depois disso leva cerca de 1 min. Para evitar, cadastre um ping a cada 10 min em `https://<serviço>.onrender.com/health` (ex.: cron-job.org). O limite de banda do plano gratuito é pequeno: deixe o agente publicando só durante as aulas.

## Testes

```bash
npm test
```
