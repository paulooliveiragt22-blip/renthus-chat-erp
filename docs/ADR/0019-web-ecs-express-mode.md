# ADR 0019 — O site sai da Vercel e passa a rodar no ECS Express Mode

**Status:** aceito (2026-11-28). `zampell.com.br`, `www.zampell.com.br` e `app.zampell.com.br` apontam para o balanceador e o certificado cobre os três. `app.renthus.com.br` e `platform.renthus.com.br` permanecem no DNS atual.
**Data:** 2026-11-28
**Aprovação do dono:** 2026-11-28, depois da crítica do desenho Fargate montado à mão. O desenho aprovado é o ECS Express Mode.
**Escopo técnico:** hospedar o aplicativo Next.js (painel, landpage, rotas `app/api/*` e os oito crons HTTP) na conta AWS que já publica os workers, região `sa-east-1`.
**Escopo comercial:** não muda plano, preço, trial, carteira de IA nem o contrato do WhatsApp.
**Governança:** `governanca-seguranca-negocio.mdc` (segredo só no servidor, empresa só da sessão), `projeto-pre-producao-radical.mdc` (sem deixar os dois hosts atendendo o mesmo domínio), `decisoes-negocio-antes-codigo.mdc`

---

## Contexto

O aplicativo web está no projeto Vercel `renthus-chat-erp`. Na noite de 2026-11-28 o dono abriu o site e viu “This deployment is temporarily paused”.

Medição lida no painel da Vercel nessa mesma noite:

| Recurso | Uso | Teto do plano grátis |
|---|---|---|
| Fluid Active CPU | 4 h 41 min | 4 h |
| Functions Storage | 3,9 GB | 10 GB |
| Function Invocations | 336 mil | 1 milhão |
| CDN Requests | 230 mil | 1 milhão |

O aviso do painel era “Unpauses in 29d 23h”. O único item acima do teto era a CPU ativa. A consulta do projeto na hora mostrou `live: false`. O último deploy de produção estava `READY` (commit `f5b82814`, formulário de contato). A pausa não foi falha de build.

A documentação de preço da Vercel (página Pricing, lida em 2026-11-28) confirma o mecanismo: no Hobby, Active CPU tem 4 horas incluídas. No Pro, a CPU ativa deixa de ter esse teto e passa a cobrança sob demanda, com variação por região. O assento adicional do Pro está tabelado em US$ 20 por mês. O dono pesquisou que, com muitos clientes, essa cobrança por tempo de função fica cara. A decisão foi sair da Vercel, não subir de plano.

O que gasta essa CPU é o processo do Next, não o WhatsApp. O chat do site (`app/api/public/site-chat`) declara `maxDuration = 60` e segura a função enquanto o modelo responde. O worker de entrada, o de saída e o reconciliador já são Lambda em `sa-east-1`, na conta `696457893414`, pelo contrato do ADR 0003. Eles não entram nesta mudança.

Não existe `Dockerfile` no repositório. O build oficial é `next build --webpack` com heap de 8 GB (`package.json`, Next `16.3.0`). O PC do dono tem Docker Desktop. O Fargate não compila o Next.

Domínios que o projeto Vercel atende hoje e que precisam continuar iguais, para o WhatsApp, o Pagar.me e o Google não pedirem cadastro novo:

- `zampell.com.br`
- `www.zampell.com.br`
- `app.zampell.com.br`
- `app.renthus.com.br`
- `platform.renthus.com.br`

Os hostnames `*.vercel.app` não migram. O redirect do Google Calendar já registrado é `https://app.zampell.com.br/api/admin/google-calendar/callback`.

Os crons que a Vercel dispara estão em `vercel.json`. A autorização real é `Authorization: Bearer`, com `CRON_SECRET` (`lib/security/cronAuth.ts`). O header `x-vercel-cron` é informativo e não autentica. Em produção o segredo é obrigatório quando `VERCEL_ENV` ou `NODE_ENV` é `production`. O `next start` sobe com `NODE_ENV=production`, então o mesmo portão vale no container.

| Rota | Agenda (UTC, como no `vercel.json`) |
|---|---|
| `/api/billing/mark-abandoned` | `0 9 * * *` |
| `/api/billing/expire-trials` | `0 10 * * *` |
| `/api/billing/charge` | `0 11 * * *` |
| `/api/billing/webhook-health` | `0 12 * * *` |
| `/api/chatbot/detect-abandoned-carts` | `10 3 * * *` |
| `/api/marketplace/sync-catalog` | `0 4 * * *` |
| `/api/platform/alerts/check` | `30 4 * * *` |
| `/api/platform/audit/archive` | `0 5 1 * *` |

O ADR 0003 já tinha deixado estes crons na Vercel, com a nota de que o EventBridge os chamaria por HTTP. Esta ADR cumpre essa nota e tira o aplicativo da Vercel.

---

## O que a documentação da AWS mudou na sugestão

A primeira sugestão foi montar, à mão, um serviço Fargate, um balanceador e a rede. A leitura da documentação em 2026-11-28 (Context7 sobre os docs da AWS) corrige isso.

**App Runner não é opção para conta nova.** A página “AWS App Runner availability change” e o guia “Choosing a modern application strategy” dizem que o App Runner fechou para clientes novos em 30 de abril de 2026. Cliente existente pode continuar. Conta nova, ou esta migração, deve usar Amazon ECS Express Mode.

**ECS Express Mode é o caminho curto.** A mesma página descreve o modo: uma chamada recebe a imagem do container e dois papéis IAM. A AWS cria, na conta, o serviço ECS no Fargate, o Application Load Balancer, a escala automática e a rede. Não há taxa pelo modo. A conta é a dos recursos criados.

**Amplify Hosting não serve para este aplicativo.** A documentação de hosting Next.js (`defineHosting`) mostra o SSR como função Lambda, com `memorySize` e `timeout` (o exemplo usa 30 segundos). O chat do site espera o modelo dentro do pedido HTTP. Isso recoloca a cobrança por duração e um teto de tempo. É o mesmo tipo de conta que pausou a Vercel.

**O balanceador não cabe numa zona só.** `create-load-balancer` exige sub-redes em pelo menos duas zonas de disponibilidade. Uma tarefa Fargate não apaga esse balanceador.

**A rede pública tem regra fechada.** O guia de VPC manda: o grupo do balanceador aceita HTTP e HTTPS da internet (`0.0.0.0/0`); o grupo do servidor aceita tráfego só do grupo do balanceador. O tutorial de serviço Fargate com `awsvpc` usa `assignPublicIp: ENABLED` para a tarefa em sub-rede pública. Sem NAT, a tarefa precisa desse IP para puxar imagem, falar com o Supabase, com a Meta e com o modelo. O IP público só é aceitável com o grupo de segurança no formato do guia. Grupo aberto publica a porta do Node.

**Uma tarefa é o tamanho desta fase.** Duas tarefas cobrem falha de zona e a troca de imagem, e dobram o Fargate. O dono aceitou uma tarefa agora. A segunda não entra nesta entrega.

---

## Decisão

### D1 — Um serviço ECS Express Mode em `sa-east-1`

O painel, a landpage e as rotas `app/api/*` passam a ser um serviço ECS Express Mode na conta `696457893414`, região `sa-east-1`. A primeira chamada pede a imagem e os dois papéis. O modo cria o Fargate, o balanceador, a escala e a rede.

Antes de criar, a implementação confirma que o Express Mode existe em `sa-east-1`. Se a API recusar a região, os mesmos recursos (Fargate, balanceador em duas zonas, escala, rede) são criados de forma explícita nessa região. Não se muda de região para encaixar o modo.

Contagem desejada inicial: **1** tarefa. CPU e memória da tarefa saem da imagem medida no Docker Desktop, com piso de 1 vCPU e 2 GB se a imagem do Next não subir com menos. Não se copia o exemplo de CDK que pede 6 tarefas.

### D2 — A imagem nasce neste PC e o Fargate só executa

O Docker Desktop gera a imagem. O build interno é o mesmo comando do `package.json` (`next build --webpack`, heap de 8 GB). A imagem de execução usa a saída `standalone` do Next 16, o comando equivalente a `next start` e a porta `3000`. O repositório da imagem é ECR em `sa-east-1`.

Variáveis `NEXT_PUBLIC_*` entram no build. Segredo não entra na imagem. Segredo entra na tarefa, a partir do Secrets Manager, só em runtime.

A imagem sobe no container local e responde em `GET /api/health` antes de qualquer recurso de produção na AWS.

#### D2.1 — Emenda (2026-11-29): o build passa para o GitHub Actions

**Aprovação do dono:** 2026-11-29. Motivo: o Docker Desktop do PC tem 4 GB e o `next build` estourou a memória (código 134) e travou o motor do Docker. A imagem passa a ser gerada pelo runner do GitHub.

- `.github/workflows/deploy-web.yml` roda em push na `main` (ignorando `docs/`, `tests/`, `supabase/`, `*.md`) e em `workflow_dispatch`.
- Autenticação por OIDC. Provedor `token.actions.githubusercontent.com` na conta `696457893414` e role `renthus-github-deploy-web`, com trust limitado a `repo:paulooliveiragt22-blip/renthus-chat-erp:ref:refs/heads/main`. Não há chave AWS no GitHub.
- A role só pode: logar e enviar imagem ao repositório ECR `renthus-web`, ler o segredo `renthus-web/production`, atualizar o serviço ECS e passar as três roles do serviço.
- O arquivo de ambiente do build vem do Secrets Manager (`renthus-web/production`), é gravado no disco do runner só durante o build, entra como `--secret` do BuildKit e é apagado no fim. Não entra na imagem e não vira GitHub Secret.
- A imagem recebe a tag com os 8 primeiros caracteres do SHA do commit. O heap do build sobe a 6 GB (`NODE_HEAP_MB`) e o cache de camadas fica no cache do Actions.
- O serviço é atualizado por `update-express-gateway-service` com o container atual, a imagem nova e a lista de segredos relida do Secrets Manager. O job espera `rolloutState=COMPLETED` e chama `GET /api/health` em `app.zampell.com.br`.
- `scripts/deploy-web.ps1` fica como caminho manual de emergência.
- Reverter é apontar o serviço para uma tag anterior do ECR.

### D3 — HTTPS nos cinco domínios atuais

O balanceador termina TLS com certificado na região `sa-east-1`, cobrindo:

- `zampell.com.br`
- `www.zampell.com.br`
- `app.zampell.com.br`
- `app.renthus.com.br`
- `platform.renthus.com.br`

Em 2026-11-28 o dono adiou `app.renthus.com.br` e `platform.renthus.com.br`. O certificado desta etapa cobre `zampell.com.br` e `www.zampell.com.br`. `app.zampell.com.br` continua em CNAME para a Vercel, e o CAA publicado nesse alvo só autoriza GlobalSign, Let's Encrypt, Google e Sectigo. A Amazon não emite certificado para esse nome enquanto o CNAME existir. Ele entra no certificado quando o CNAME sair da Vercel.

O timeout de inatividade do balanceador fica em pelo menos 60 segundos, que é o teto já declarado na rota do chat do site. A sonda do balanceador é `GET /api/health`.

O DNS desses nomes só aponta para o balanceador depois que a sonda no nome provisório do balanceador passar. Até esse apontamento, a Vercel continua pausada e o domínio público continua na tela de pausa. Não há site antigo saudável para voltar no meio da troca.

### D4 — Rede

Internet só na porta 443 do balanceador. A tarefa só aceita conexão vinda do grupo de segurança do balanceador. A tarefa fica em sub-rede pública com IP público, para sair à internet sem NAT. Não se cria NAT Gateway nesta entrega.

### D5 — Segredos e ambiente de produção

Os valores que hoje estão na Vercel de produção são copiados para o Secrets Manager. Ninguém cola segredo em ADR, commit, imagem ou chat.

A tarefa do site não recebe `AWS_ACCESS_KEY_ID` nem `AWS_SECRET_ACCESS_KEY`. Quem envia mensagem para as filas é a role `renthus-web-task`, com `sqs:SendMessage` só em `renthus-inbound.fifo` e `renthus-outbound.fifo`. O container marca `AWS_USE_TASK_ROLE=1`. O SDK usa a credencial da tarefa. `scripts/check-production-env.mjs --strict` aceita a ausência das chaves estáticas nesse modo.

O gate `scripts/check-production-env.mjs` roda com `--strict` sobre o conjunto que vai para a tarefa, antes do serviço receber tráfego. O script hoje só liga sozinho com `VERCEL_ENV=production`. No container esse nome não existe. O `--strict` é o portão.

`CRON_SECRET` é obrigatório na tarefa. Sem ele, com `NODE_ENV=production`, as rotas de cron respondem erro de configuração.

### D6 — Os oito crons passam para o EventBridge Scheduler

Cada linha da tabela do contexto vira um agendamento EventBridge, no mesmo horário UTC, com `POST` ou `GET` na rota correspondente do novo host público e o header `Authorization: Bearer` do `CRON_SECRET`. Não se autentica por header de cron da Vercel.

O alvo é o domínio público já estável (`app.zampell.com.br`), não o nome provisório do balanceador. Em 2026-11-28 as oito regras foram ligadas nesse host, em UTC, com o mesmo método de cada rota (`POST` nas três de cobrança, `GET` nas outras).

### D7 — O que não se move

Permanecem como estão:

- `renthus-inbound-worker`, `renthus-outbound-worker`, `renthus-outbox-reconcile`, alias `live`, filas SQS e o reconciliador (ADR 0003)
- Supabase, projeto `zwcfuvohxmvlxhdfbgxo`
- URLs de webhook da Meta, do Pagar.me e o redirect do Google, porque o hostname não muda
- Carteira de IA, planos e o teto de mensagens do chat do site

### D8 — Um host só, depois da troca

Quando o DNS apontar para o balanceador e a sonda nos cinco nomes passar, o projeto Vercel deixa de ser o host. Não se mantém os dois recebendo o mesmo domínio. A Vercel pode permanecer pausada até o fim do ciclo. Não se reativa o plano grátis como caminho paralelo.

### D9 — Regra dos domínios próprios segue a regra do ECS (2026-12-01)

O ECS Express faz deploy canário (5% por 3 min, depois 100% e mais 3 min antes de desligar a versão antiga). Quem troca o tráfego é a regra que o Express gerencia no listener 443 (prioridade 44990, host `*.ecs.sa-east-1.on.aws`), alternando o peso entre os dois target groups `ecs-gateway-tg-*`. A regra dos domínios próprios (prioridade 10: `zampell.com.br`, `www`, `app`, `platform`, `app.renthus.com.br`) foi criada à mão com target group fixo. Depois de cada deploy ela ficava no grupo antigo e o site respondia 503 até alguém trocar o encaminhamento.

O ECS aceita uma regra de produção só por serviço. A correção é a Lambda `renthus-alb-rule-mirror` (`infra/renthus-alb-rule-mirror`, deploy por `scripts/deploy-alb-rule-mirror.ps1`), disparada pela regra EventBridge `renthus-alb-rule-mirror-1m`. A cada minuto ela copia os pesos da regra 44990 para a regra 10, e só chama `ModifyRule` quando há diferença. Um minuto cabe nos 3 minutos que o ECS mantém a versão antiga viva, então a troca não gera 503. A role `renthus-alb-rule-mirror-role` só pode ler regras e alterar a regra 10.

Se o serviço Express for recriado, o ARN da regra 44990 muda e o script precisa ser rodado de novo com o ARN novo.

### D10 — Client admin do Supabase é único por processo (2026-12-01)

Com o site num processo Node de vida longa, a memória da tarefa subia cerca de 1% de 2 GB por hora, sem relação com o tráfego, até o heap chegar a ~1 GB e o processo cair por falta de memória (2026-12-01 14:06, após ~36 h no ar). A sonda do balanceador chama `GET /api/health` a cada 30 s, e essa rota, como quase toda rota server-side, chamava `createAdminClient()`, que criava um client novo do supabase-js a cada chamada.

Medição em Node puro (supabase-js 2.89, `fetch` simulado, 8 mil instâncias, após GC): o client com as opções padrão retém ~7,3 KB por instância descartada. Com `autoRefreshToken: false` cai para ~0,4 KB. O `createServerClient` do `@supabase/ssr` já fica em ~0,4 KB.

Decisão: `createAdminClient()` devolve uma instância única por processo, criada com `persistSession: false`, `autoRefreshToken: false` e `detectSessionInUrl: false`. A service role não tem sessão. É proibido chamar `auth.signIn*`, `setSession` ou `exchangeCodeForSession` nesse client, porque o estado passaria a ser compartilhado entre requisições. Login continua nos clients de sessão (`lib/supabase/server.ts` e `client.ts`).

A confirmação é a métrica `MemoryUtilization` do serviço `renthus-web` parar de subir em linha reta depois do deploy.

---

## Consequências

- A conta mensal deixa de ser “4 horas de CPU e o site pausa”. Passa a ser a tarefa Fargate ligada o mês inteiro, mais o balanceador nas duas zonas, mais dados de saída. Visita ociosa não soma hora de CPU da Vercel. Vários chats longos ao mesmo tempo ocupam a única tarefa e, se a escala do Express Mode subir a contagem, a conta do Fargate sobe por tarefa, não por segundo de função.
- A conta da IA (tokens e carteira) e a do Supabase continuam, em qualquer host.
- Uma zona ou um deploy que derruba a única tarefa tira o painel e a landpage do ar até a tarefa nova ficar saudável. O WhatsApp não depende dessa tarefa.
- O build de 8 GB acontece no PC, não no Fargate. PC sem memória ou sem Docker Desktop bloqueia a publicação da imagem.
- `VERCEL_ENV` deixa de existir. Código que trate “produção” só por esse nome precisa ser visto na implementação. O portão de cron já aceita `NODE_ENV=production`.

---

## Fora desta ADR

- Segunda tarefa, NAT, WAF gerenciado e multi-região.
- Mover o banco para fora do Supabase.
- Mudar o worker, a fila ou o alias `live`.
- Republicar o worker por causa desta troca de host.
- Inventar preço de Fargate ou de balanceador. A implementação mede a tarefa real. Não grava estimativa como contrato.
