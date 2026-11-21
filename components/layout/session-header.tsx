import { usuarioAtual } from "@/lib/session"

import { AppHeader } from "./app-header"

/**
 * O cabeçalho com quem entrou. Lê a sessão, então fica dentro de um
 * `<Suspense>` no layout; enquanto carrega, o layout mostra o cabeçalho sem o
 * usuário.
 */
export async function SessionHeader() {
  const usuario = await usuarioAtual()
  return (
    <AppHeader
      usuario={{
        nome: usuario.nome,
        iniciais: usuario.iniciais,
        // O protótipo mostra o primeiro papel do usuário.
        papel: usuario.papeis[0] ?? "sem papel",
      }}
    />
  )
}
