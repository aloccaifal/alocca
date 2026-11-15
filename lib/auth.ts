import "server-only"

import { banco } from "@aloca/banco"
import { type Autenticacao, criarAutenticacao } from "@aloca/banco/autenticacao"
import { nextCookies } from "better-auth/next-js"

function variavel(nome: "BETTER_AUTH_SECRET" | "BETTER_AUTH_URL") {
  const valor = process.env[nome]
  if (!valor) throw new Error(`${nome} não está definida. Copie o .env.example para .env (README, seção Banco de dados).`)
  return valor
}

// Uma instância só por processo, como o banco(): em desenvolvimento, o Next
// recarrega os módulos a cada mudança.
const global = globalThis as typeof globalThis & { __alocaAutenticacao?: Autenticacao }

/**
 * O Better Auth do app, sobre o banco do `DATABASE_URL`. É criado na primeira
 * chamada, e não na importação, para o build não exigir o banco.
 */
export function autenticacao(): Autenticacao {
  global.__alocaAutenticacao ??= criarAutenticacao(banco(), {
    segredo: variavel("BETTER_AUTH_SECRET"),
    url: variavel("BETTER_AUTH_URL"),
    // Grava o cookie da sessão nas ações de servidor. Precisa ser o último plugin.
    plugins: [nextCookies()],
  })
  return global.__alocaAutenticacao
}
