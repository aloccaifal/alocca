import { ErroDeEntrada, hePdf, lerCorpo, sha256Hex } from "@/lib/horario-oficial/arquivo"
import { extrairDocumento } from "@/lib/horario-oficial/extrator"

/**
 * Exceções que o pdfjs levanta para arquivo que não dá para ler: a pessoa resolve reenviando
 * um PDF válido, então merecem mensagem própria. O nome é estável entre versões do pdfjs.
 */
const ILEGIVEIS = new Set(["InvalidPDFException", "PasswordException", "MissingPDFException"])

export async function POST(requisicao: Request): Promise<Response> {
  try {
    if (!(requisicao.headers.get("content-type") ?? "").includes("application/pdf"))
      throw new ErroDeEntrada("Selecione um PDF.")
    const bytes = await lerCorpo(requisicao)
    if (!hePdf(bytes)) throw new ErroDeEntrada("O arquivo não é um PDF.")
    // O pdfjs transfere o ArrayBuffer para o worker: depois de extrair, `bytes` lê zero.
    const arquivo = {
      nome: requisicao.headers.get("x-nome-arquivo")?.trim() || "horario.pdf",
      bytes: bytes.length,
      sha256: await sha256Hex(bytes),
    }
    const paginas = new URL(requisicao.url).searchParams.get("paginas") ?? "todas"
    const extracao = await extrairDocumento(bytes, paginas)
    return Response.json({ ...extracao, arquivo })
  } catch (erro) {
    // Problema com o que chegou: devolvemos a explicação. O resto é interno — vai para o log,
    // e a tela recebe só uma frase, porque mensagem de biblioteca entrega caminho do servidor.
    if (erro instanceof ErroDeEntrada) return Response.json({ erro: erro.message }, { status: 400 })
    console.error("[api/horario-oficial/extrair]", erro)
    const ilegivel = erro instanceof Error && ILEGIVEIS.has(erro.name)
    return Response.json(
      ilegivel
        ? { erro: "Não foi possível ler este PDF. Ele pode estar corrompido ou protegido por senha." }
        : { erro: "Falha inesperada ao ler o PDF. Tente de novo e, se persistir, avise a administração." },
      { status: ilegivel ? 400 : 500 },
    )
  }
}
