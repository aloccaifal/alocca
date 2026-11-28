import type { documentos } from "@aloca/contracts"
import { ErroDoServico, exportarMapa, FalhaNoPdf, gerarFormularioDeVistoria, gerarPlacas } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"

const STATUS: Record<string, number> = { sem_permissao: 403, entrada_invalida: 400, nao_encontrado: 404 }

/** Um id da URL, ou nada quando falta ou não é número. */
function idDe(busca: URLSearchParams, nome: string): number | undefined {
  const valor = busca.get(nome)
  return valor && /^\d+$/.test(valor) ? Number(valor) : undefined
}

/**
 * Os documentos do semestre da tela, para baixar (A6): o mapa de salas em PDF, XLSX ou CSV (RF064), as
 * placas das salas (RF066) e o formulário de vistoria do bloco (RF016). O PDF sai do Gotenberg, com o
 * leiaute do pacote de documentos. É rota, e não Server Action, porque o navegador baixa o arquivo por
 * um link:
 *
 * - `/api/documentos/mapa?formato=pdf&bloco=1&curso=2&turno=1`
 * - `/api/documentos/placas?sala=3` ou `?bloco=1` (sem nenhum, todas as salas ativas); `&soComUso=1` deixa de fora as salas sem aula
 * - `/api/documentos/vistoria?bloco=1`
 */
export async function GET(request: Request, { params }: { params: Promise<{ documento: string }> }) {
  const { documento } = await params
  const busca = new URL(request.url).searchParams
  try {
    const ctx = await contextoDoUsuario()
    const semestreId = await semestreDaTelaId(ctx)
    const blocoId = idDe(busca, "bloco")
    let arquivo: documentos.ArquivoGerado
    if (documento === "mapa") {
      const turnoId = idDe(busca, "turno")
      const cursoId = idDe(busca, "curso")
      arquivo = await exportarMapa(ctx, {
        semestreId,
        formato: (busca.get("formato") ?? "pdf") as documentos.ExportarMapa["formato"],
        ...(blocoId ? { blocoId } : {}),
        ...(cursoId ? { cursoId } : {}),
        ...(turnoId ? { turnoId } : {}),
      })
    } else if (documento === "placas") {
      const salaId = idDe(busca, "sala")
      arquivo = await gerarPlacas(ctx, {
        semestreId,
        ...(salaId ? { salaId } : blocoId ? { blocoId } : {}),
        ...(busca.get("soComUso") === "1" ? { soComUso: true } : {}),
      })
    } else if (documento === "vistoria" && blocoId) {
      arquivo = await gerarFormularioDeVistoria(ctx, { semestreId, blocoId })
    } else {
      return new Response("Documento não encontrado.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } })
    }
    return new Response(new Uint8Array(arquivo.conteudo), {
      headers: {
        "content-type": arquivo.tipo,
        // O nome do bloco pode ter acento: o nome vai também codificado (RFC 6266), e o simples, sem acento.
        "content-disposition": `attachment; filename="${arquivo.nome.normalize("NFD").replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(arquivo.nome)}`,
      },
    })
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso passa adiante.
    unstable_rethrow(erro)
    // O Gotenberg fora do ar: o motivo é a mensagem da falha, que diz o que fazer.
    if (erro instanceof FalhaNoPdf) return new Response(erro.message, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } })
    const status = erro instanceof ErroDoServico ? (STATUS[erro.tipo] ?? 422) : 500
    return new Response(paraResultado(erro).motivo, { status, headers: { "content-type": "text/plain; charset=utf-8" } })
  }
}
