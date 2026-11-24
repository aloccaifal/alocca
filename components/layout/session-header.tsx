import { NaoEncontrado } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"

import { lerSemestreDaTela, lerSemestresParaEscolher } from "@/lib/server/contexto"
import { escolherSemestreAction } from "@/lib/semestres/actions"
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
      escolher={escolherSemestreAction}
      usuario={{
        nome: usuario.nome,
        iniciais: usuario.iniciais,
        // O protótipo mostra o primeiro papel do usuário.
        papel: usuario.papeis[0] ?? "sem papel",
      }}
    />
  )
}

/**
 * O semestre que as telas mostram e os do banco para escolher. Sem semestre, o cabeçalho diz isso; uma
 * falha de leitura não derruba a página.
 */
async function lerSemestreDoCabecalho() {
  try {
    const [{ id, codigo, anoLetivo, situacao }, opcoes] = await Promise.all([lerSemestreDaTela(), lerSemestresParaEscolher()])
    return { atual: { id, codigo, anoLetivo, situacao }, opcoes }
  } catch (erro) {
    unstable_rethrow(erro)
    if (!(erro instanceof NaoEncontrado)) paraResultado(erro)
    return null
  }
}
