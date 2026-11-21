import { hePdf, lerCorpo, sha256Hex } from "@/lib/horario-oficial/arquivo"
import { extrairDocumento } from "@/lib/horario-oficial/extrator"

export async function POST(requisicao: Request): Promise<Response> {
  try {
    if (!(requisicao.headers.get("content-type") ?? "").includes("application/pdf"))
      throw new Error("Selecione um PDF.")
    const bytes = await lerCorpo(requisicao)
    if (!hePdf(bytes)) throw new Error("O arquivo não é um PDF.")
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
    return Response.json(
      { erro: erro instanceof Error ? erro.message : "Falha ao ler o PDF." },
      { status: 400 },
    )
  }
}
