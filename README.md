# StudyFlow

App pessoal de organização dos estudos (PWA offline-first). Planejamento completo na Fase 1 (documento de arquitetura).

## Estrutura
- `apps/web`: React + TypeScript + Vite + Tailwind (deploy na Vercel)
- `packages/shared`: schemas Zod das 23 entidades e tipos (usados pelo app e, depois, pela Lambda)
- `infra`: AWS SAM (Fase 6; nada é criado na AWS sem autorização)
- `docs`: custos, deploy e runbook

## Comandos
```
npm install
npm run dev        # desenvolvimento
npm run build      # typecheck + build + PWA
npm test           # testes
```
Ícones do PWA: `node apps/web/scripts/make-icons.mjs` (a partir de `public/favicon.svg`).

## Vercel
Framework Vite, build `npm run build`, root directory `apps/web`, output `dist`.

## Dados locais (Fase 3)
- Toda leitura e escrita passa por `apps/web/src/repositories` (nenhum módulo usa o Dexie direto).
- Cada escrita grava o registro e a fila de sincronização (`outbox`) na mesma transação.
- Exclusão = tombstone (`deletedAt`); registro nunca sincronizado é apagado de verdade.
- `removerComFilhos` exclui uma árvore inteira (ex.: edital → disciplinas → assuntos) de uma vez.
- Mudou a estrutura do banco? Adicione `version(2)` em `database/db.ts`; nunca edite a versão 1.

## Concursos e editais (Fase 4, parte 1)
- Progresso conta só as folhas (subassunto, ou assunto sem subassuntos). "Concluído" e "Revisar" contam como estudado.
- Progresso geral do concurso = média dos editais que têm assuntos (cada edital pesa igual).
- Marcar um assunto com subassuntos aplica o mesmo status a todos eles.
- Duplicar concurso/edital/disciplina/assunto copia a estrutura com progresso zerado.
- Cadastro em lote: cole a lista do edital, uma linha por item; "-" ou recuo cria subassunto.

## Teste de ponta a ponta (navegador)
Com `npm run build` e `npm run preview -w @studyflow/web` rodando:
`pip install playwright && python apps/web/e2e/fluxo_concursos.py` (usa o Chrome instalado).

## Cronogramas, erros e questões (Fase 4, parte 2)
- Cronograma → módulos (B1, I2…) → disciplinas do módulo (ligadas ao edital ou com nome livre) → aulas. Sem limite de quantidade.
- Progresso = aulas concluídas ÷ aulas; também soma as horas pela duração estimada.
- Visualizações: lista, calendário (pela data prevista) e quadro (Não iniciada / Em andamento / Concluída).
- Caderno de erros e Questões são por concurso; nos indicadores, disciplinas com o mesmo nome em editais diferentes somam juntas.
- "Criar flashcard" a partir de um erro grava no baralho do concurso (uma vez por erro).
- Páginas carregadas sob demanda; o service worker guarda todas para uso offline.

## Flashcards e Dashboard (Fase 4, parte 3)
- Repetição espaçada SM-2 em `apps/web/src/services/sm2.ts`. Notas: Errei (q=2), Difícil (3), Bom (4), Fácil (5).
  Facilidade começa em 2,5 e nunca fica abaixo de 1,3. Errei zera a sequência e volta em 1 dia; acertos: 1 dia, 6 dias e depois intervalo × facilidade.
  A revisão vence à meia-noite local do dia calculado.
- Cada resposta atualiza o cartão e grava um registro em `revisao` na mesma transação.
- Sessão de estudo (`/flashcards/estudar`): novos + vencidos, embaralhados; cartão errado volta ao fim da fila; atalhos Espaço e 1–4.
  Treino livre (`?modo=livre`) não altera o agendamento nem o histórico.
- Baralhos podem ficar soltos ou ligados a concurso, curso ou idioma. Cartões: busca sem acento, filtros, favorito, duplicar (volta como novo).
- Dashboard (`pages/usePainel.ts` + `services/painel.ts`): só números de registros reais; sem registro aparece "—".
  Sequência = dias seguidos com revisão de flashcard, questões registradas ou sessão de estudo (vale até ontem se hoje ainda está vazio).
  Tempo de estudo vem de `sessaoEstudo` (o Pomodoro, Fase 5, é quem vai registrar sessões).
- Teste de ponta a ponta: `python apps/web/e2e/fluxo_flashcards_dashboard.py`.

## Pomodoro, configurações e backup (Fase 5, parte 1)
- Pomodoro (`services/pomodoro.ts`): o tempo vem de carimbos (epoch), não de contagem de ticks; pausa congela o relógio.
  O estado fica no aparelho (sobrevive a recarregar) e o `PomodoroProvider` termina as fases em qualquer tela. Alarme só com o app aberto.
  Cada foco vira uma `sessaoEstudo` (duração sem as pausas). Encerrar antes do fim registra o que foi estudado se passou de 1 minuto.
  Se o app estava fechado quando o tempo acabou, a sessão termina no instante em que acabou, não "agora".
- Configurações: nome, tema (claro/escuro/sistema), durações do Pomodoro, aviso de fim de fase e metas (horas/dia, horas/semana, questões/dia, revisões/dia).
  O registro `configuracao` só passa a existir quando algo é salvo.
- Backup (`services/backup.ts`): JSON completo (sem excluídos e sem estado de sincronização), CSV por tabela (`;` e BOM, abre no Excel).
  Restaurar mostra uma prévia e nunca sobrescreve em silêncio: registro que já existe e é diferente (ou foi excluído aqui) só é substituído se você marcar.
- Banco: a tabela interna `meta` foi renomeada para `metadados` (versões 2 a 4), porque colidia com a entidade `meta` (metas). O deviceId é preservado.
- Teste de ponta a ponta: `python apps/web/e2e/fluxo_pomodoro_config_backup.py`.

## Idiomas e Faculdade (Fase 5, parte 2)

**Idiomas** (`/idiomas`): cadastro de idiomas (lista pronta com Inglês, Espanhol, Francês, Italiano, Alemão, Japonês, Coreano e Mandarim, ou código próprio), vocabulário com tradução, pronúncia, exemplo, categoria, dificuldade e observações; no Mandarim há hanzi, pinyin, tom e radical. Estudo com repetição espaçada (SM-2, mesmos atalhos dos flashcards), sentido inverso (tradução → palavra) e treino livre. Notas de gramática/exercícios/anotações. Progresso: palavras dominadas (intervalo ≥ 21 dias), meta semanal e minutos por semana vindos das sessões do Pomodoro. Pronúncia usa a Web Speech API do navegador (sem áudio gravado); pode ficar muda se o aparelho não tiver voz do idioma.

**Faculdade e cursos** (`/faculdade`): graduações e cursos livres, disciplinas (professor, semestre, carga horária, materiais com link), atividades (aula, trabalho, prova) com prazo, nota e nota máxima (padrão 10), média por disciplina e geral (Σnota/ΣnotaMax×10), progresso por atividades concluídas e próximos prazos (atrasado / hoje / próximos 7 dias). O painel inicial lista palavras vencidas e prazos próximos em "Para hoje".

Excluir idioma ou curso remove em cascata os itens ligados (com aviso); as sessões de estudo permanecem no histórico.

Testes: `npm test` (103) e `e2e/fluxo_idiomas_faculdade.py`.

## Calendário e Relatórios (Fase 5, parte 3)

**Calendário** (`/calendario`): visão mensal que junta, sem copiar dados, as aulas do cronograma (data prevista), as atividades da faculdade (aula, trabalho, prova, pelo prazo), as sessões de estudo do Pomodoro e os eventos próprios. Filtros por grupo (Estudo, Provas, Prazos, Pessoal) e link para a origem de cada item. Eventos próprios: categoria, dia inteiro ou com horário, fim opcional, repetição (todo dia/semana/mês/ano, com "repetir até") e lembrete (na hora, 10/30 min, 1 h ou 1 dia antes). Lembretes funcionam só com o aplicativo aberto (conferência a cada 30 s; sem notificação push). A recorrência grava um subconjunto de RRULE (`FREQ=…;UNTIL=…`).

**Relatórios** (`/relatorios`): períodos (7/30/90 dias, mês, tudo) e filtro por concurso (vale para horas, questões e erros). Tempo estudado (total, dias estudados, média por dia estudado, por semana e por área), questões (taxa de acerto, evolução semanal, por disciplina), erros por motivo, revisões de flashcards por nota e taxa de lembrança, e a situação atual de flashcards, idiomas e faculdade. Exportar CSV: uma linha por dia (minutos, questões, acertos, revisões). Sem registros, os campos mostram "—".

Testes: `npm test` (120) e `e2e/fluxo_calendario_relatorios.py`.

## Nuvem e sincronização (Fase 6)

Preparada, **não implantada**: nada foi criado na AWS. Veja **`docs/AWS.md`** (custos por serviço, limites gratuitos, como evitar cobranças, implantação e como desfazer).

- `infra/template.yaml` (AWS SAM): Cognito de usuário único (sem cadastro público), DynamoDB provisionado 10/10 sem autoscaling, Lambda com Function URL (sem API Gateway), IAM de privilégio mínimo, logs com retenção.
- `apps/api`: a Lambda (valida token Cognito, valida entrada, regra de conflito atômica) + `servidor-local` para testes sem AWS.
- `packages/shared/src/sync.ts`: o protocolo (`POST /sync`) compartilhado entre app e API.
- App: `src/auth` (login Cognito), `src/sync` (motor, conflitos), `modules/sincronizacao` (tela em Configurações e sincronização automática). Sem `VITE_*` configuradas o app segue 100% local. Use `apps/web/.env.example` como modelo.
- Testes: `npm test` (web, 164) e `npm run test:api` (30); veja `docs/TESTES.md` (Fase 7); e2e `e2e/fluxo_sincronizacao.py`.

## Testes (Fase 7)
`docs/TESTES.md` explica como rodar tudo (unitários, API, e2e no navegador incluindo uso **sem internet**), o que está coberto e o que os testes não provam. Resumo: 164 testes no app, 30 na API, 8 fluxos e2e; cobertura de linhas ~96 % na lógica do app e 100 % na API.

## Publicação (Fase 8)
Roteiro completo, na ordem certa (GitHub → Vercel → AWS → ligar o app → teste com dois aparelhos): **`docs/PUBLICACAO.md`**. Custos e como desfazer: `docs/AWS.md`. Testes: `docs/TESTES.md`.
