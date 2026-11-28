# StudyFlow na AWS — custos, segurança e implantação

> **Estado atual: NADA foi criado na AWS.** Este documento e a pasta `infra/` só preparam o terreno.
> Nenhum comando abaixo deve ser executado sem a sua autorização explícita.

## 1. Leia antes de autorizar

**Seu plano é o Paid** (confirmado por você em 28/11/2026). Isso muda dois pontos importantes:

- **A conta não fecha em 6 meses** (esse risco existe só no plano *Free*). O app e a nuvem continuam funcionando.
- **Não há trava automática de gasto.** Os serviços usados têm limites gratuitos **permanentes** (Lambda, DynamoDB, Cognito, CloudWatch Logs, descritos abaixo), mas o que passar deles **é cobrado de verdade**. Por isso o **alerta de orçamento de US$ 1/mês é obrigatório antes de implantar** (seção 4) e o desenho foi feito para ficar longe dos limites.

Consequências práticas (por isso o StudyFlow é *offline-first*):

- Os seus dados **sempre existem no aparelho** (IndexedDB). A nuvem é só a cópia que sincroniza PC e Android.
- Se a nuvem sair do ar ou você a apagar, o app continua funcionando e **nada se perde**; só a sincronização para.
- Faça **backup em Configurações** com frequência (JSON). Ele é independente da AWS.
- Créditos promocionais da conta, se houver, aparecem em Billing; não dependa deles: o desenho não exige créditos.

## 2. Checklist por serviço (o que seria criado)

Limites gratuitos conforme as páginas oficiais de preços consultadas em novembro de 2026; **confirme sempre na página do serviço antes de implantar**, pois a AWS pode mudar as regras.

### 2.1 Amazon Cognito (login de uma única pessoa)
- **Finalidade:** autenticar você. User pool com **cadastro público desligado** (só o administrador cria usuários) e plano **Essentials**.
- **Limite gratuito:** 10.000 usuários ativos por mês (MAU), sem prazo, nos planos Lite e Essentials. Você é 1 usuária.
- **Possível cobrança:** acima de 10.000 MAU (US$ 0,015/MAU no Essentials) — irrelevante aqui. Recursos do plano *Plus* e envio de e-mails em volume (SES) não são usados; o e-mail padrão do Cognito é suficiente para a senha temporária.
- **Como evitar:** não trocar para o plano Plus; não criar mais usuários; não ativar proteção avançada contra ameaças.
- **Como excluir:** `aws cognito-idp delete-user-pool --user-pool-id <id>` (o recurso tem `DeletionPolicy: Retain`, então sobrevive à exclusão da stack até você apagar).

### 2.2 Amazon DynamoDB (onde os dados sincronizados ficam)
- **Finalidade:** uma tabela `studyflow-dados` (um item por registro, particionado por usuária) com um índice local `porSeq` para buscar mudanças em ordem.
- **Modo e capacidade:** **provisionado** (nunca sob demanda), **10 RCU / 10 WCU**, **sem autoscaling**, classe Standard.
- **Limite gratuito:** 25 GB de armazenamento e 25 RCU + 25 WCU provisionadas por região (sem prazo; vale só para capacidade *provisionada* na classe Standard). 10+10 cabem com folga.
- **Possível cobrança:** passar de 25 RCU/WCU somadas na região (não use outras tabelas provisionadas na região `us-east-1`), mudar para sob demanda, ligar **backup contínuo (PITR)**, **replicação global**, **Streams** ou **criptografia com KMS gerenciado pelo cliente**. Tudo isso está **desligado** no template.
- **Como evitar:** não mexer nesses recursos; o template já deixa `DeletionProtectionEnabled: true` (evita apagar por engano).
- **Como excluir:** `aws dynamodb update-table --table-name studyflow-dados --no-deletion-protection-enabled` e depois `aws dynamodb delete-table --table-name studyflow-dados`.
- **Atenção à capacidade:** 10 WCU significa ~10 gravações de até 1 KB por segundo, com "rajada" acumulada. A **primeira sincronização de muitos registros** (ex.: restaurar um backup grande) pode ser limitada; o app recebe "servidor ocupado", espera e continua sozinho. É mais lento, não perde dados.

### 2.3 AWS Lambda + Function URL (a API)
- **Finalidade:** a função `studyflow-sync` (Node.js 22, arm64, 256 MB, 15 s) valida o token do Cognito, valida cada registro, aplica a regra de conflito e fala com o DynamoDB. A **Function URL** é o endereço HTTPS dela — **sem API Gateway**.
- **Limite gratuito:** 1 milhão de requisições e 400.000 GB-s de computação por mês, sem prazo. Function URL não tem cobrança adicional.
- **Possível cobrança:** tráfego de saída da AWS acima do gratuito (um app pessoal não chega perto) e uso acima de 1 milhão de chamadas/mês. A URL é pública (qualquer um pode *chamar*), mas sem token válido a função recusa na hora; ainda assim cada chamada conta como requisição. Por isso há o parâmetro opcional `LimiteExecucoesSimultaneas` como freio.
- **Como evitar:** manter a URL em segredo prático (não divulgar), usar o parâmetro de limite e acompanhar o alarme de orçamento (seção 4).
- **Como excluir:** apagar a stack (`sam delete`), o que remove a função e a URL.

### 2.4 Amazon CloudWatch Logs (logs da Lambda)
- **Finalidade:** ver erros da função. Grupo `/aws/lambda/studyflow-sync` com **retenção de 14 dias** (parâmetro).
- **Limite gratuito:** 5 GB de ingestão e de armazenamento por mês (sempre gratuito, conferir na página de preços).
- **Possível cobrança:** logs sem expiração acumulando; por isso a retenção é limitada. A função só registra erros internos, nunca dados seus nem tokens.
- **Como excluir:** removido junto com a stack.

### 2.5 AWS IAM (permissões)
- **Finalidade:** uma *role* da função com **privilégio mínimo**: `dynamodb:PutItem` na tabela, `dynamodb:Query` na tabela e no índice `porSeq`, e escrita no próprio grupo de logs. Nada de Scan, Delete, Update ou outras tabelas.
- **Custo:** gratuito.
- **Como excluir:** removida junto com a stack.

### 2.6 AWS CloudFormation e um bucket S3 de artefatos (usados pelo `sam deploy`)
- **Finalidade:** o SAM cria a stack pelo CloudFormation e envia o pacote da função para um bucket S3 que ele mesmo cria (`--resolve-s3`). **Este bucket é o único uso de S3** e guarda só o código da função (~1 MB), não os seus dados.
- **Limite gratuito:** CloudFormation não cobra por recursos da AWS; o armazenamento tem custo de centavos por GB/mês (a franquia gratuita do S3 depende do plano e dos créditos da conta; confira em Billing).
- **Possível cobrança:** centavos por mês, no máximo, por um pacote de ~1 MB; ainda assim apague-o ao desfazer tudo.
- **Como excluir:** depois de apagar a stack, esvazie e apague o bucket `aws-sam-cli-managed-default-…` (`aws s3 rb s3://<bucket> --force`).

## 3. O que NÃO é usado (e não será ligado sem autorização)
RDS, Aurora, **API Gateway**, NAT Gateway, EC2, ELB, S3 para dados do app, monitoramento pago (X-Ray, Application Signals, alarmes extras), backups avançados (PITR/AWS Backup), DynamoDB Streams, tabelas globais, WAF, SES, SNS, KMS próprio, Secrets Manager e qualquer recurso de analytics.

## 4. Antes e depois de implantar (passo a passo — só após a sua autorização)

**Antes (no console, sem comandos):**
1. **Billing → Budgets:** crie um orçamento de **US$ 1/mês** com alerta por e-mail em 50 % e 100 %. (Os dois primeiros orçamentos são gratuitos.)
2. **Billing → plano da conta:** já confirmado como *Paid*. Confira também se há créditos ativos e até quando.
3. Crie um acesso para a linha de comando com o **IAM Identity Center** (ou um usuário IAM com permissões só para CloudFormation/Lambda/DynamoDB/Cognito/Logs/IAM-roles/S3-SAM). **Nunca** use a conta root; **nunca** salve chaves no repositório, em `.env` versionado ou no frontend.

**Implantação:**
```bash
npm install                 # na raiz do projeto (traz o esbuild)
cd infra
cfn-lint template.yaml      # opcional: já foi validado
sam build
cp samconfig.toml.exemplo samconfig.toml   # ajuste as origens (seu domínio da Vercel + http://localhost:5173)
sam deploy                  # revise o "changeset" antes de confirmar
```
**Depois:**
1. Crie o seu usuário (e **só ele**), com e-mail seu e senha temporária:
   `aws cognito-idp admin-create-user --user-pool-id <id> --username seu@email.com --user-attributes Name=email,Value=seu@email.com Name=email_verified,Value=true --temporary-password '<senha-temporária-forte>'`
2. Leia o `sub` do usuário (`admin-get-user`) e rode `sam deploy` de novo com `SubPermitido=<sub>`: assim **só a sua conta** passa na API, mesmo que alguém crie outro usuário por engano.
3. Copie as *Outputs* da stack para as variáveis da Vercel (Settings → Environment Variables): `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_AWS_REGION`. São **públicas**; não há nenhum segredo no frontend.
4. Abra o app → Configurações → Sincronização → entre com a senha temporária e defina a sua.
5. Teste com dois aparelhos: crie algo no PC, sincronize, veja no Android.

## 5. Como desfazer tudo
```bash
sam delete                                   # remove função, URL, role e logs
aws dynamodb update-table --table-name studyflow-dados --no-deletion-protection-enabled
aws dynamodb delete-table --table-name studyflow-dados
aws cognito-idp delete-user-pool --user-pool-id <id>
aws s3 rb s3://<bucket-do-sam> --force
```
Seus dados locais não são afetados; só a cópia na nuvem some.

## 6. Segurança em resumo
- **Nenhuma credencial AWS no navegador.** O app só conhece a URL da API e os identificadores públicos do Cognito.
- A Lambda **valida o token de acesso** (assinatura, expiração, emissor, cliente) com a biblioteca oficial `aws-jwt-verify`; o identificador da usuária vem **só do token**, nunca do corpo da requisição. Cada usuária só alcança a própria partição (`U#<sub>`).
- **Validação de entrada** com os mesmos esquemas do app (Zod): entidade, id, envelope, campos, tamanho (máx. 100 KB por registro, 1 MB por requisição, 10 operações por chamada). Campos desconhecidos são descartados e a `version` enviada pelo aparelho é ignorada (quem decide é o servidor).
- **Erros genéricos** para o app (`nao_autorizado`, `erro_interno`…); o detalhe fica só no log.
- **CORS** restrito às origens autorizadas (na Function URL) e **conferido de novo pela Lambda**.
- **Sem cadastro público**; senha mínima de 12 caracteres; revogação de tokens ligada; sessão de 30 dias (refresh token).
- **Limites conhecidos:** o login usa o fluxo `USER_PASSWORD_AUTH` (senha por HTTPS direto ao Cognito; o app não a guarda), mais simples que SRP e sem biblioteca extra; os tokens ficam no `localStorage` do navegador (o app não carrega scripts de terceiros, mas um aparelho comprometido expõe a sessão — "Sair" revoga o token).

## 7. Como funciona a sincronização (resumo)
- Cada alteração local vai para uma **fila** (`outbox`) na mesma transação que grava o registro. Offline, a fila só cresce.
- Online, o app envia a fila em lotes de 10 e depois pede as mudanças do servidor a partir do último `cursor` (relendo uma folga de 10 s para não perder gravações simultâneas).
- Cada envio informa a **versão que o aparelho conhecia** (`baseVersion`). O servidor só grava se ela for igual à atual (travamento otimista no DynamoDB). Reenviar a mesma operação é seguro (`opId`).
- Se a versão mudou, **nada é sobrescrito**: o registro vira **conflito** e o app mostra as diferenças campo a campo, com duas escolhas explícitas — *manter a deste aparelho* ou *usar a do servidor*.
- Exclusões viram *tombstones* e também sincronizam. Dados vindos do servidor que o app não consegue ler são ignorados.

## 8. Testar sem AWS
`npm run servidor-local -w @studyflow/api` sobe a **mesma lógica da Lambda** em `http://localhost:8787`, com dados em memória e login de mentira (só para desenvolvimento). Com as variáveis `VITE_*` apontando para ele, dá para testar a sincronização completa sem criar nada na AWS.
