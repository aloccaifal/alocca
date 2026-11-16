import { usernameClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

/** O Better Auth no navegador: entrar, sair e trocar a senha, pela rota /api/auth. */
export const authCliente = createAuthClient({ plugins: [usernameClient()] })
