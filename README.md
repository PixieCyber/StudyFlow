<div align="center">

<img src="apps/web/public/icons/icon-192.png" alt="Logo do StudyFlow" width="96" height="96" />

# StudyFlow

**Organização pessoal de estudos, offline-first, em um único app.**
Concursos, faculdade, idiomas, flashcards, Pomodoro e relatórios, com sincronização opcional entre aparelhos.

![Dashboard](image.png)
![Concursos](image-1.png)
![Idiomas](image-3.png)
![Relatório](image-4.png)

</div>

---

## Sobre

O **StudyFlow** é um PWA para quem estuda para concursos e, ao mesmo tempo, cursa faculdade, aprende idiomas e precisa manter a rotina em ordem. Tudo funciona **sem internet**: os dados ficam no aparelho (IndexedDB) e a nuvem é apenas uma cópia opcional para sincronizar PC e celular.

**Princípios do projeto**

- **Offline-first:** o app é totalmente utilizável sem conexão e sem backend.
- **Seus dados são seus:** backup completo em JSON e CSV, independente de qualquer serviço.
- **Números honestos:** indicadores vêm só de registros reais; sem dados, aparece "—".
- **Custo controlado:** a infraestrutura de nuvem foi desenhada para caber nos limites gratuitos da AWS.
- **Segurança por padrão:** nenhuma credencial AWS no navegador, entrada validada e privilégio mínimo no IAM.

## Funcionalidades

| Módulo | O que faz |
|---|---|
| **Início** | Painel com sequência de estudo, metas e "Para hoje" (revisões vencidas e prazos próximos). |
| **Concursos e editais** | Concursos → editais → disciplinas → assuntos e subassuntos, com progresso por folha, status, duplicação e **cadastro em lote** colando o edital. |
| **Cronogramas** | Módulos, disciplinas e aulas, em visão de lista, calendário ou quadro. |
| **Caderno de erros** | Registro de erros por motivo, com revisão e criação de flashcard a partir do erro. |
| **Questões** | Registro de questões resolvidas, taxa de acerto e evolução por disciplina. |
| **Flashcards** | Repetição espaçada **SM-2**, atalhos de teclado, treino livre, baralhos ligados a concurso, curso ou idioma. |
| **Idiomas** | Vocabulário com pronúncia (Web Speech API), estudo nos dois sentidos, notas de gramática, suporte a hanzi, pinyin e tom no Mandarim. |
| **Faculdade e cursos** | Disciplinas, atividades, prazos, notas e médias por disciplina e geral. |
| **Pomodoro** | Temporizador baseado em carimbos de tempo (sobrevive a recarregar), com sessões registradas automaticamente. |
| **Calendário** | Visão mensal que reúne aulas, provas, prazos, sessões e eventos próprios, com recorrência e lembretes. |
| **Relatórios** | Tempo estudado, acerto, erros por motivo, revisões e exportação em CSV. |
| **Configurações** | Tema claro/escuro/sistema, durações do Pomodoro, metas, backup e restauração com prévia. |
| **Sincronização** | Login e sync entre aparelhos, com resolução de conflitos campo a campo. |

## Arquitetura

Monorepo com npm workspaces:

```
studyflow/
├── apps/
│   ├── web/          # PWA: React + TypeScript + Vite + Tailwind
│   └── api/          # Lambda de sincronização + servidor local de desenvolvimento
├── packages/
│   └── shared/       # Schemas Zod (23 entidades) e protocolo de sync, usados por app e API
├── infra/            # AWS SAM (template.yaml)
└── docs/             # AWS.md (custos e implantação) e TESTES.md
```

**Como os dados fluem**

```
 Telas (React)  ──►  Repositórios  ──►  Dexie / IndexedDB
                                          │  (registro + fila "outbox" na mesma transação)
                                          ▼
                                    Motor de sync  ──►  Lambda (Function URL)  ──►  DynamoDB
                                    (opcional)           valida token Cognito
```

- Toda leitura e escrita passa por `apps/web/src/repositories`; nenhum módulo acessa o Dexie diretamente.
- Exclusão é um *tombstone* (`deletedAt`), o que permite sincronizar remoções.
- Cada envio informa a `baseVersion` conhecida; o servidor só grava se ela for a atual (travamento otimista). Se houve mudança, nada é sobrescrito e o registro vira **conflito**, resolvido pela usuária.
- Reenviar a mesma operação é seguro (`opId` idempotente).

## Stack

**App:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · React Hook Form · Zod · Dexie · Recharts · date-fns · vite-plugin-pwa (Workbox)

**Nuvem (opcional):** AWS SAM · Amazon Cognito (usuário único, sem cadastro público) · DynamoDB provisionado 10/10 sem autoscaling · Lambda Node.js 22 (arm64) com Function URL, sem API Gateway · `aws-jwt-verify`

**Qualidade:** Vitest · Testing Library · fake-indexeddb · Playwright (Python) para e2e

## Como começar

**Pré-requisitos:** Node.js 22+ e npm.

```bash
git clone https://github.com/<seu-usuario>/studyflow.git
cd studyflow
npm install
npm run dev
```

O app abre em `http://localhost:5173` e funciona 100% local, sem nenhuma configuração.

### Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Typecheck, build e geração do PWA |
| `npm test` | Testes do app |
| `npm run test:api` | Testes da API |
| `npm run typecheck` / `typecheck:api` | Verificação de tipos |
| `npm run cobertura` | Testes com relatório de cobertura |
| `npm run servidor-local` | API local em `http://localhost:8787` (sem AWS) |

Para regenerar os ícones do PWA a partir do `favicon.svg`: `node apps/web/scripts/make-icons.mjs`.

## Sincronização (opcional)

Sem variáveis `VITE_*`, a sincronização fica desativada e o app segue totalmente local. Para ativá-la, copie `apps/web/.env.example` para `apps/web/.env` e preencha (todas são públicas, **não há segredos no frontend**):

```env
VITE_API_BASE_URL=
VITE_COGNITO_USER_POOL_ID=
VITE_COGNITO_CLIENT_ID=
VITE_AWS_REGION=us-east-1
```

Para testar a sincronização completa **sem criar nada na AWS**, use o servidor local:

```bash
npm run servidor-local
```

> **Status da nuvem:** a infraestrutura está **preparada, mas ainda não implantada**. Custos por serviço, limites gratuitos, passo a passo de implantação e como desfazer tudo estão em [`docs/AWS.md`](docs/AWS.md).

## Testes

| Camada | Quantidade | Cobertura de linhas |
|---|---|---|
| App (serviços, banco, repositórios, auth, sync, utilitários) | 164 testes | ~96% |
| API (Lambda) | 30 testes | 100% |
| Fluxos e2e em navegador real (desktop e celular, inclusive **sem internet**) | 8 fluxos | n/a |

Destaques:

- **Convergência:** 3 aparelhos com operações aleatórias, offline intermitente e conflitos nas duas direções terminam com dados idênticos, sem fila nem conflito pendente.
- **API com entradas hostis:** 300 corpos aleatórios, ids que tentam escapar da partição do usuário e limites de tamanho.
- **Guardas de segurança e custo:** testes que leem o projeto e garantem, por exemplo, ausência de SDK/chaves AWS no frontend, IAM restrito a `PutItem` e `Query` e DynamoDB sem autoscaling, PITR ou streams.

Os e2e usam Python + Playwright:

```bash
pip install playwright
npm run build -w @studyflow/web
npx vite preview --port 4173 --strictPort -w @studyflow/web
python3 apps/web/e2e/fluxo_concursos.py   # rode cada fluxo_*.py
```

Detalhes do que está coberto e do que os testes **não** provam em [`docs/TESTES.md`](docs/TESTES.md).

## Deploy do frontend

O app está configurado para a **Vercel** (`apps/web/vercel.json` já inclui rewrites de SPA e cabeçalhos de segurança):

- Framework: Vite
- Root directory: `apps/web`
- Build command: `npm run build`
- Output directory: `dist`

## Segurança em resumo

- Nenhuma credencial AWS no navegador; o app só conhece a URL da API e IDs públicos do Cognito.
- O token é validado na Lambda (assinatura, expiração, emissor e cliente); o identificador do usuário vem **só do token**.
- Entrada validada com os mesmos schemas Zod do app, com limites de tamanho e campos desconhecidos descartados.
- Cognito sem cadastro público, senha mínima de 12 caracteres e revogação de tokens.
- IAM com privilégio mínimo e CORS restrito às origens autorizadas.

Limitações conhecidas estão documentadas em [`docs/AWS.md`](docs/AWS.md#6-segurança-em-resumo).

## Roadmap

- [x] Fases 1 a 5: módulos de estudo, offline-first e PWA
- [x] Fase 6: protocolo de sincronização, API e infraestrutura como código
- [x] Fase 7: bateria de testes, convergência e guardas de segurança
- [ ] Fase 8: implantação na AWS e validação com dois aparelhos reais

## Contribuindo

Este é um projeto pessoal, mas sugestões e issues são bem-vindas. Antes de abrir um pull request, rode `npm test`, `npm run test:api` e `npm run typecheck`.

---

<div align="center">
Feito para estudar com mais constância e menos fricção.
</div>
