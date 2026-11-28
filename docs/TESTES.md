# Testes do StudyFlow (Fase 7)

## Como rodar
```bash
npm test                 # app (web): 164 testes
npm run test:api         # API/Lambda: 30 testes
npm run typecheck        # tipos do app
npm run typecheck:api    # tipos da API
npm run cobertura        # app + API com relatório de cobertura (só leitura)
```

## Testes de ponta a ponta (navegador real, desktop 1280×850 e celular 390×844)
Precisam de um servidor com o app já construído. Os scripts ficam em `apps/web/e2e/` (Python + Playwright, Chrome instalado).
```bash
pip install playwright
npm run build -w @studyflow/web
npx vite preview --port 4173 --strictPort -w @studyflow/web   # build normal (sem backend)
python3 apps/web/e2e/fluxo_concursos.py                         # rode cada fluxo_*.py
```
- `fluxo_offline.py`: abre o app, **desliga a rede**, recarrega, cria/lê dados, navega e volta a rede sem perder nada.
- `fluxo_sincronizacao.py`: precisa também do servidor local (`npm run servidor-local`, porta 8787) e de um build com `VITE_API_BASE_URL=http://localhost:8787` servido na porta 4174 (o Cognito é simulado dentro do teste; **nada sai para a internet**).

## O que está coberto
| Área | Como |
|---|---|
| Regras de negócio (SM-2, Pomodoro, progresso, calendário, relatórios, backup, lote de assuntos) | testes unitários |
| Banco local, fila de envio, exclusão em cascata, tombstones | testes com IndexedDB simulado |
| **Isolamento entre concursos** (excluir um não toca no outro) | `fase7.test.ts` |
| Protocolo de sincronização e regra de conflito | `fase6.test.ts`, `api.test.ts` |
| **Convergência**: 3 aparelhos, operações aleatórias, offline intermitente, conflitos resolvidos nas duas direções → todos terminam iguais, sem fila nem conflito | `fase7-convergencia.test.ts` (4 sementes fixas) |
| **API com entradas hostis**: 300 corpos aleatórios, ids que tentam escapar da partição, origem parecida, usuária vindo do corpo, limites de tamanho | `seguranca.test.ts` |
| **Guardas de segurança/custo lendo o projeto**: sem SDK/chaves AWS no frontend, só 4 variáveis `VITE_*`, senha nunca gravada, `.env` e `samconfig.toml` no `.gitignore`, template só com os serviços previstos, DynamoDB 10/10 sem autoscaling/PITR/streams, IAM só `PutItem`/`Query`, Cognito sem cadastro público | `fase7.test.ts` |
| Fluxos reais no navegador, incluindo **uso sem internet** | e2e (8 scripts, desktop e celular, sem erros de console) |

## Cobertura medida
- Lógica do app (serviços, banco, repositórios, auth, sync, utilitários): **96 % das linhas**, 95 % das instruções, 87 % dos ramos.
- API (Lambda): **100 % das linhas**, 93 % dos ramos (fora o arquivo de entrada `index.ts`, que só liga as peças à AWS).
- Telas (`.tsx`) não entram na cobertura unitária: são exercitadas pelos e2e.

## O que os testes NÃO provam
- Comportamento contra a AWS de verdade (Cognito, DynamoDB, Function URL): será validado na implantação (Fase 8), com um roteiro de teste com dois aparelhos.
- iPhone/iPad (fora do escopo) e outros navegadores além do Chrome.
- Carga real: o DynamoDB está limitado a 10 WCU de propósito; o app espera e tenta de novo.
