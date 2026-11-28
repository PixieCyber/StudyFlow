import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { CognitoJwtVerifier } from 'aws-jwt-verify'
import { ArmazemDynamo } from './dynamo'
import { criarHandler } from './handler'

/** Ponto de entrada da Lambda. Toda a configuração vem de variáveis de ambiente definidas pelo template SAM. */
const exigir = (nome: string) => {
  const v = process.env[nome]
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`)
  return v
}

const verificador = CognitoJwtVerifier.create({
  userPoolId: exigir('USER_POOL_ID'),
  clientId: exigir('USER_POOL_CLIENT_ID'),
  tokenUse: 'access',
})

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })

export const handler = criarHandler({
  armazem: new ArmazemDynamo(doc, exigir('TABELA')),
  validarToken: async (token) => ({ sub: (await verificador.verify(token)).sub }),
  origensPermitidas: exigir('ORIGENS_PERMITIDAS').split(',').map((o) => o.trim()).filter(Boolean),
  subPermitido: process.env.SUB_PERMITIDO || undefined,
})
