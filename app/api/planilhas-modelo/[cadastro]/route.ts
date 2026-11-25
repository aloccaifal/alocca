import type { importacao } from "@aloca/contracts"
import { ErroDoServico, planilhaModelo, planilhaModeloDoHorario } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"

const STATUS: Record<string, number> = { sem_permissao: 403, entrada_invalida: 400, nao_encontrado: 404 }

/**
 * A planilha modelo de um cadastro, para baixar (RF088). É rota, e não Server Action, porque o navegador
 * baixa o arquivo por um link: `/api/planilhas-modelo/cursos`, ou `?semestre=2` nos cadastros do semestre.
 */
export async function GET(request: Request, { params }: { params: Promise<{ cadastro: string }> }) {
  const { cadastro } = await params
  const semestre = new URL(request.url).searchParams.get("semestre")
  try {
    const ctx = await contextoDoUsuario()
    // O horário oficial não é um cadastro da importação genérica: tem a planilha dele, do semestre da tela.
    const arquivo =
      cadastro === "horario-oficial"
        ? await planilhaModeloDoHorario(ctx, { semestreId: await semestreDaTelaId(ctx) })
        : await planilhaModelo(ctx, {
            cadastro: cadastro as importacao.CadastroImportavel,
            ...(semestre && /^\d+$/.test(semestre) ? { semestreId: Number(semestre) } : {}),
          })
    return new Response(new Uint8Array(arquivo.conteudo), {
      headers: {
        "content-type": arquivo.tipo,
        "content-disposition": `attachment; filename="${arquivo.nome}"`,
      },
    })
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso passa adiante.
    unstable_rethrow(erro)
    const status = erro instanceof ErroDoServico ? (STATUS[erro.tipo] ?? 422) : 500
    return new Response(paraResultado(erro).motivo, { status, headers: { "content-type": "text/plain; charset=utf-8" } })
  }
}
