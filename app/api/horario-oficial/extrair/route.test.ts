import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"
import { caminhoFixture, fixtureDisponivel } from "../../../../lib/horario-oficial/fixtures/caminho"
import { POST } from "./route"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja lib/horario-oficial/fixtures/gerar.md")

async function enviar(bytes: Uint8Array, tipo: string, query = "") {
  const requisicao = new Request("http://localhost/api/horario-oficial/extrair" + query, {
    method: "POST",
    headers: { "content-type": tipo, "x-nome-arquivo": "horario.pdf" },
    body: bytes as unknown as BodyInit,
  })
  const resposta = await POST(requisicao)
  return { status: resposta.status, corpo: await resposta.json() }
}

describe("POST /api/horario-oficial/extrair", () => {
  it("recusa o que nao e application/pdf", async () => {
    const { status, corpo } = await enviar(
      new TextEncoder().encode("coluna1,coluna2") as unknown as Uint8Array,
      "text/plain",
    )
    expect(status).toBe(400)
    expect(corpo.erro).toBeTruthy()
  })

  it("recusa bytes que nao comecam com a assinatura de PDF", async () => {
    const { status, corpo } = await enviar(
      new TextEncoder().encode("not a pdf at all"),
      "application/pdf",
    )
    expect(status).toBe(400)
    expect(corpo.erro).toBeTruthy()
  })
})

describe.skipIf(!tem)("POST /api/horario-oficial/extrair com o fixture", () => {
  it("devolve paginas, total e referencia ao arquivo", async () => {
    const pdf = await readFile(caminhoFixture())
    const { status, corpo } = await enviar(
      new Uint8Array(pdf),
      "application/pdf",
      "?paginas=todas",
    )
    expect(status).toBe(200)
    expect(corpo.totalPaginas).toBe(6)
    expect(corpo.paginas).toHaveLength(6)
    expect(corpo.arquivo.nome).toBe("horario.pdf")
    expect(corpo.arquivo.bytes).toBe(pdf.length)
    expect(corpo.arquivo.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it("so processa as paginas pedidas, na ordem pedida", async () => {
    const pdf = await readFile(caminhoFixture())
    const { corpo } = await enviar(new Uint8Array(pdf), "application/pdf", "?paginas=1,3")
    expect(corpo.paginas.map((p: { pagina: number }) => p.pagina)).toEqual([1, 3])
    expect(corpo.totalPaginas).toBe(6)
  })

  it("recusa pagina fora do documento citando o total", async () => {
    const pdf = await readFile(caminhoFixture())
    const { status, corpo } = await enviar(new Uint8Array(pdf), "application/pdf", "?paginas=99")
    expect(status).toBe(400)
    expect(corpo.erro).toContain("6")
  })

  it("nao devolve detalhe interno ao cliente quando o pdf e ilegivel", async () => {
    // Bytes com a assinatura de PDF mas conteudo lixo: a pessoa precisa saber que o arquivo
    // nao presta, nao ler mensagem de biblioteca nem caminho do servidor.
    const { status, corpo } = await enviar(
      new TextEncoder().encode("%PDF-1.7\n\n\n"),
      "application/pdf",
      "?paginas=todas",
    )
    expect(status).toBe(400)
    expect(String(corpo.erro)).not.toMatch(/pdfjs|Cannot find module|\/home\/|\.next|worker/i)
    expect(String(corpo.erro).length).toBeGreaterThan(0)
  })

  it("aceita intervalo 2-4", async () => {
    const pdf = await readFile(caminhoFixture())
    const { corpo } = await enviar(new Uint8Array(pdf), "application/pdf", "?paginas=2-4")
    expect(corpo.paginas.map((p: { pagina: number }) => p.pagina)).toEqual([2, 3, 4])
  })
})
