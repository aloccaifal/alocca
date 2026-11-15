import { toNextJsHandler } from "better-auth/next-js"

import { autenticacao } from "@/lib/auth"

// Entrar, sair, sessão e troca de senha, pelo Better Auth.
export function GET(requisicao: Request) {
  return toNextJsHandler(autenticacao()).GET(requisicao)
}

export function POST(requisicao: Request) {
  return toNextJsHandler(autenticacao()).POST(requisicao)
}
