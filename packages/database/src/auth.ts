/**
 * Autenticação com o Better Auth sobre as tabelas do modelo (plano do banco,
 * D8; modelo lógico, B15), em `@aloca/database/auth`.
 *
 * - **Entrada:** login ou e-mail, e senha. Sessões ficam no banco, na tabela
 *   `sessao`, sem o IP e o navegador de quem entrou (RNF015).
 * - **Sem cadastro aberto:** só a Administração inclui usuários, pelo
 *   `incluirUsuario` (`users.ts`), porque o histórico exige o autor da
 *   inclusão (B15).
 * - **Usuário inativo não entra** (RN46). Desativar apaga as sessões abertas
 *   (`desativarUsuario`).
 *
 * O app cria a instância em `lib/auth.ts`, com o `banco()` e o plugin de
 * cookies do Next. Os testes criam com o PGlite.
 */
import "server-only"

import { betterAuth, type BetterAuthPlugin } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { username } from "better-auth/plugins"
import { eq } from "drizzle-orm"

import * as schema from "./schema"
import type { Executor } from "./types"

import {
  MENSAGEM_USUARIO_INATIVO,
  REGRAS_DO_LOGIN,
  TAMANHO_MAXIMO_DA_SENHA,
  TAMANHO_MINIMO_DA_SENHA,
} from "./access-rules"

export { MENSAGEM_USUARIO_INATIVO, REGRAS_DO_LOGIN, TAMANHO_MAXIMO_DA_SENHA, TAMANHO_MINIMO_DA_SENHA }

export interface OpcoesDaAutenticacao {
  /** Segredo que assina os cookies (`BETTER_AUTH_SECRET`). */
  segredo: string
  /** Endereço do sistema (`BETTER_AUTH_URL`), como `https://salas.maceio.ifal.edu.br`. */
  url: string
  /** Plugins a mais, como o `nextCookies()` do app, que precisa ser o último. */
  plugins?: BetterAuthPlugin[]
}

export function criarAutenticacao(db: Executor, opcoes: OpcoesDaAutenticacao) {
  const datas = { createdAt: "criadoEm", updatedAt: "atualizadoEm" }

  return betterAuth({
    secret: opcoes.segredo,
    baseURL: opcoes.url,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: TAMANHO_MINIMO_DA_SENHA,
      maxPasswordLength: TAMANHO_MAXIMO_DA_SENHA,
    },
    advanced: {
      // id numérico gerado pelo banco. validateSchema: false porque o modelo não tem
      // colunas que não usamos (imagem do usuário, tokens de OAuth). O teste
      // test/auth/sign-in.test.ts garante os fluxos que usamos.
      database: { generateId: "serial", validateSchema: false },
    },
    // Em desenvolvimento, a porta do `next dev` muda (3000 ocupado, verificação em outra porta)
    // e o Better Auth compara a origem da requisição com `BETTER_AUTH_URL` assim que a requisição
    // traz cookie — sem cookie, ele nem olha. O sintoma é `INVALID_ORIGIN` no login, para quem já
    // tentou entrar antes, sem relação nenhuma com a senha. Confiar em localhost de qualquer porta
    // resolve isso localmente e não se aplica à produção. É opção de topo: dentro de `advanced`
    // ela é ignorada sem aviso.
    ...(process.env.NODE_ENV === "production"
      ? {}
      : { trustedOrigins: ["http://localhost:*", "http://127.0.0.1:*"] }),
    user: {
      modelName: "usuario",
      fields: { name: "nome", emailVerified: "emailVerificado", ...datas },
      additionalFields: {
        ativo: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    session: {
      modelName: "sessao",
      fields: { userId: "usuarioId", expiresAt: "expiraEm", ...datas },
    },
    account: {
      modelName: "conta",
      fields: { userId: "usuarioId", accountId: "contaId", providerId: "provedorId", password: "senha", ...datas },
    },
    verification: {
      modelName: "verificacao",
      fields: { identifier: "identificador", value: "valor", expiresAt: "expiraEm", ...datas },
    },
    databaseHooks: {
      session: {
        create: {
          // RN46: a senha pode estar certa, mas o usuário inativo não ganha sessão.
          before: async (sessao) => {
            const [dono] = await db
              .select({ ativo: schema.usuario.ativo })
              .from(schema.usuario)
              .where(eq(schema.usuario.id, Number(sessao.userId)))
            if (!dono?.ativo) throw new APIError("FORBIDDEN", { message: MENSAGEM_USUARIO_INATIVO })
            // RNF015: o Better Auth preenche o IP e o navegador de quem entra. Sem valor, o
            // adaptador não grava os campos, e a tabela `sessao` nem tem essas colunas.
            return { data: { ipAddress: undefined, userAgent: undefined } }
          },
        },
      },
    },
    plugins: [
      username({
        minUsernameLength: REGRAS_DO_LOGIN.minimo,
        maxUsernameLength: REGRAS_DO_LOGIN.maximo,
        schema: { user: { fields: { username: "login", displayUsername: "loginExibicao" } } },
      }),
      ...(opcoes.plugins ?? []),
    ],
  })
}

export type Autenticacao = ReturnType<typeof criarAutenticacao>
