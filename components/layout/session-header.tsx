import { NaoEncontrado } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"

import { lerSemestreDeTrabalho } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"
import { usuarioAtual } from "@/lib/session"

import { AppHeader } from "./app-header"

/**
 * O cabeçalho com quem entrou. Lê a sessão, então fica dentro de um
 * `<Suspense>` no layout; enquanto carrega, o layout mostra o cabeçalho sem o
 * usuário.
 */
export async function SessionHeader() {
  const [usuario, semestre] = await Promise.all([usuarioAtual(), lerSemestreDoCabecalho()])
  return (
    <AppHeader
      semestre={semestre}
      usuario={{
        nome: usuario.nome,
        iniciais: usuario.iniciais,
        // O protótipo mostra o primeiro papel do usuário.
        papel: usuario.papeis[0] ?? "sem papel",
      }}
    />
  )
}

/** O semestre de trabalho do banco. Sem ele, o cabeçalho diz isso; uma falha de leitura não derruba a página. */
async function lerSemestreDoCabecalho() {
  try {
    const { codigo, anoLetivo } = await lerSemestreDeTrabalho()
    return { codigo, anoLetivo }
  } catch (erro) {
    unstable_rethrow(erro)
    if (!(erro instanceof NaoEncontrado)) paraResultado(erro)
    return null
  }
}
