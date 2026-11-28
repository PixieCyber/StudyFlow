# Publicação do StudyFlow (Fase 8)

Ordem certa, porque uma etapa depende da outra:

1. **GitHub** (repositório privado) ✅ feito junto com esta fase.
2. **Vercel**: publica o app e gera o endereço (`https://….vercel.app`), que a API precisa conhecer (CORS).
3. **AWS**: sobe Cognito + DynamoDB + Lambda usando esse endereço. **Só após a sua autorização explícita**; os comandos são seus, executados no seu computador.
4. **Vercel de novo**: coloca os 4 identificadores públicos da AWS e republica.
5. **Teste com dois aparelhos** e instalação no Android.

> Nada aqui cria recurso sozinho. Cada bloco de comandos é uma etapa que você decide rodar.

---

## 1. GitHub
Repositório: `PixieCyber/StudyFlow` (privado). O CI (`.github/workflows/ci.yml`) roda tipos, testes e build a cada envio; usa os minutos gratuitos do GitHub (2.000/mês em repositórios privados no plano Free) e leva ~2 min por execução. Para desligar: apague o arquivo.

Segredos: nunca versione `.env*` (exceto `.env.example`) nem `infra/samconfig.toml`; o `.gitignore` já os exclui e um teste confere isso.

## 2. Vercel (plano Hobby, gratuito)
1. Entre em <https://vercel.com> com a conta do GitHub.
2. **Add New → Project** → autorize o app da Vercel **somente no repositório `StudyFlow`** → *Import*.
3. Configure:
   - **Root Directory:** `apps/web`
   - **Framework Preset:** Vite (o `vercel.json` já define comandos e cabeçalhos)
   - Em *Root Directory*, deixe marcada **"Include source files outside of the Root Directory in the Build Step"** (o app usa o pacote `packages/shared`).
   - **Node.js Version:** 22.x (Settings → General).
   - **Não** adicione variáveis ainda.
4. **Deploy**. Anote o endereço de produção (ex.: `https://studyflow-xxxx.vercel.app`).
5. Abra o endereço: o app funciona 100 % local (a sincronização aparece desativada). Teste instalar o PWA no Chrome do PC e do Android (menu → *Instalar app*).

Custos: Hobby não pede cartão e não cobra; ao passar dos limites a Vercel pausa o projeto em vez de cobrar. O Hobby é para uso pessoal/não comercial, que é o seu caso.
Segurança: o `vercel.json` aplica CSP (scripts só do próprio site; conexões só para o Cognito e a Function URL da AWS em `us-east-1`), HSTS, proteção contra *iframe* e política de permissões. O teste automático confere isso.
Em *Settings → Deployment Protection*, mantenha a proteção padrão para *previews*.

## 3. AWS (só com a sua autorização)

Leia antes **`docs/AWS.md`** (custos, limites gratuitos, como excluir). Resumo do que será criado: 1 Cognito (você é a única usuária), 1 tabela DynamoDB 10/10, 1 Lambda com Function URL, 1 grupo de logs (14 dias) e, só para o deploy, 1 bucket S3 pequeno do SAM.

### 3.1 Ferramentas no seu PC (uma vez)
- AWS CLI v2 e AWS SAM CLI (instaladores oficiais no site da AWS para o seu sistema).
- Node 22 (para o `sam build` empacotar a função).
- Credenciais **temporárias** via IAM Identity Center (`aws configure sso`) ou um usuário IAM só com as permissões do deploy. **Nunca use a conta root. Nunca cole chaves no chat, no repositório ou no frontend.**
- Confirme a conta e a região: `aws sts get-caller-identity` e `aws configure get region` (deve ser `us-east-1`).

### 3.2 Alerta de orçamento (obrigatório, console, sem comandos)
Billing → **Budgets** → *Create budget* → custo mensal de **US$ 1**, alertas em 50 % e 100 % para o seu e-mail.

### 3.3 Implantar
```bash
git clone https://github.com/PixieCyber/StudyFlow && cd StudyFlow
npm ci
cd infra
cp samconfig.toml.exemplo samconfig.toml
#   edite samconfig.toml: OrigensPermitidas = "https://SEU-ENDERECO.vercel.app,http://localhost:5173"
sam build
sam deploy          # leia o resumo de mudanças (changeset) e só então confirme com "y"
```
No resumo devem aparecer **somente**: Cognito UserPool e UserPoolClient, DynamoDB Table, Lambda Function (+ role e permissão), LogGroup. Se aparecer API Gateway, RDS, EC2, NAT, S3 de dados ou qualquer outra coisa, **responda "n"** e me avise.

Ao terminar, guarde os *Outputs*: `ApiBaseUrl`, `CognitoUserPoolId`, `CognitoClientId`, `AwsRegion`.

### 3.4 Criar a sua usuária (e só ela)
```bash
aws cognito-idp admin-create-user --user-pool-id <CognitoUserPoolId> \
  --username seu@email.com \
  --user-attributes Name=email,Value=seu@email.com Name=email_verified,Value=true \
  --temporary-password '<senha-temporaria-forte>' --message-action SUPPRESS
aws cognito-idp admin-get-user --user-pool-id <CognitoUserPoolId> --username seu@email.com   # copie o "sub"
```
(`--message-action SUPPRESS` evita enviar e-mail; a senha temporária é a que você digitou.)

### 3.5 Travar a API na sua conta
Edite `samconfig.toml` colocando `SubPermitido = "<sub>"` e rode `sam deploy` de novo. A partir daí, mesmo que outro usuário exista no Cognito, a API recusa.

## 4. Ligar o app à AWS
No projeto da Vercel → *Settings → Environment Variables* (Production): `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_AWS_REGION`. São públicos; **não há segredo no frontend**. Depois: *Deployments → ⋯ → Redeploy* (variáveis `VITE_*` só entram num novo build).

## 5. Roteiro de teste com dois aparelhos (PC + Android)
1. PC: *Configurações → Sincronização* → entre com e-mail + senha temporária → defina a sua senha (12+ caracteres).
2. PC: crie um concurso. Aguarde ~5 s: o status deve mostrar "sincronizado".
3. Android: instale o app, entre e confira o concurso.
4. Android: **modo avião**, edite o concurso e crie um assunto → ligue a rede → sincroniza sozinho. PC recebe.
5. **Conflito de propósito:** com os dois offline, edite o *mesmo* concurso nos dois, religue um e depois o outro. O segundo deve mostrar o aviso de conflito com as diferenças e as duas escolhas. Nada pode ser sobrescrito em silêncio.
6. Exclua algo no PC e confira que some no Android.
7. *Configurações → Backup*: exporte um JSON e guarde.
8. Em *Billing*, confirme que o gasto está em US$ 0,00.

## 6. Se algo der errado
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "Não foi possível entrar" | senha/usuário errados ou usuário sem `email_verified` | refaça 3.4; o app mostra a mensagem em português |
| Erro de CORS no console | domínio da Vercel diferente do informado | ajuste `OrigensPermitidas` e rode `sam deploy` |
| 403 na sincronização | `SubPermitido` não confere | confira o `sub` (3.4) |
| "Servidor ocupado" repetido | limite de 10 WCU na 1ª sincronização grande | espere: o app tenta de novo sozinho |
| Sincronização desativada no app | faltam as 4 variáveis `VITE_*` ou não houve *redeploy* | seção 4 |
| Quero parar tudo | — | `docs/AWS.md`, seção 5 (desfazer); os dados locais ficam |
