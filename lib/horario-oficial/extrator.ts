import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { GlobalWorkerOptions, OPS, Util, getDocument, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs"
import type { TextItem } from "pdfjs-dist/types/src/display/api.js"
import type { ExtracaoDocumento, FaixaLida, PaginaLida, TurnoNome } from "./modelo"
import { interpretarCelula } from "./celula"
import { selecionarPaginas } from "./arquivo"

// O pdfjs resolve o worker com import() de um caminho de arquivo, uma única vez (o getter é
// memoizado). Empacotado pelo Next, o caminho padrão aponta para um chunk que não existe e a
// rota quebra em runtime — os testes chamando POST() direto no Node não veem isso. Por isso o
// caminho absoluto do arquivo real, resolvido antes do primeiro getDocument.
export let motivoWorker = ""
if (!GlobalWorkerOptions.workerSrc) {
  const candidato = "pdfjs-dist/legacy/build/pdf.worker.mjs"
  const tentativas = [
    () => createRequire(import.meta.url).resolve(candidato),
    () => path.resolve(process.cwd(), "node_modules", candidato),
  ]
  for (const tentar of tentativas) {
    try {
      const caminho = tentar()
      if (caminho && existsSync(caminho)) {
        GlobalWorkerOptions.workerSrc = caminho
        break
      }
    } catch (erro) {
      motivoWorker = erro instanceof Error ? erro.message : String(erro)
    }
  }
}

// O pdfjs carrega o worker com import() de um caminho de arquivo. Empacotado pelo Next, o
// caminho padrão aponta para um chunk que não existe, e a rota quebra em runtime — os testes
// chamando POST() direto no Node não veem isso. Caminho absoluto em node_modules, resolvido
// em runtime, é o que o import() interno do pdfjs aceita.
if (!GlobalWorkerOptions.workerSrc) {
  try {
    GlobalWorkerOptions.workerSrc = createRequire(import.meta.url).resolve(
      "pdfjs-dist/legacy/build/pdf.worker.mjs",
    )
  } catch {
    // sem resolução (runtime sem node_modules acessível): o pdfjs tenta o padrão e falha
    // com a própria mensagem, que a rota devolve.
  }
}

type Rect = [number, number, number, number]
type Item = { texto: string; x: number; y: number; altura: number }

const DIAS = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira"]
const DIA_CURTO = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const TURNOS: TurnoNome[] = ["Manhã", "Tarde", "Noite"]

const HORA = String.raw`\d{1,2}[:h]\d\d`
const FAIXA_TEXTO = new RegExp(String.raw`^(${HORA})\s*[-–]\s*(${HORA})$`)
const ROTULO_AULA = /^(\d+)\s*ª?\s+aula$/i
const FIM_DE_TURNO = /FIM\s+E\s+IN[ÍI]CIO\s+DE\s+TURNO/i

const dentro = (p: { x: number; y: number }, r: Rect) =>
  p.x >= r[0] && p.x < r[2] && p.y >= r[1] && p.y < r[3]

const hora = (v: string) => v.replace("h", ":").padStart(5, "0")

// O aSc desenha cada célula como um caminho fechado de quatro lados e depois o preenche.
function caixas(ops: { fnArray: number[]; argsArray: unknown[] }, transform: number[]): Rect[] {
  let matriz = transform
  const pilha: number[][] = []
  const resultado: Rect[] = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    const op = ops.fnArray[i]
    const args = ops.argsArray[i]
    if (op === OPS.save) pilha.push(matriz)
    if (op === OPS.restore) matriz = pilha.pop() ?? transform
    if (op === OPS.transform) matriz = Util.transform(matriz, args as number[])
    if (op !== OPS.constructPath || ops.fnArray[i + 1] !== OPS.fill) continue
    const [passos, coords] = args as [number[], number[]]
    if (
      passos.length !== 5 ||
      passos[0] !== OPS.moveTo ||
      passos[4] !== OPS.closePath ||
      !passos.slice(1, 4).every((p) => p === OPS.lineTo)
    )
      continue
    const pts: number[][] = []
    for (let j = 0; j < 8; j += 2)
      pts.push(Util.applyTransform([coords[j], coords[j + 1]], matriz))
    const xs = pts.map((p) => Math.round(p[0] * 100) / 100)
    const ys = pts.map((p) => Math.round(p[1] * 100) / 100)
    if (new Set(xs).size === 2 && new Set(ys).size === 2)
      resultado.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])
  }
  return resultado
}

async function textos(page: PDFPageProxy, view: ReturnType<PDFPageProxy["getViewport"]>) {
  const itens = (await page.getTextContent()).items.filter(
    (i): i is TextItem => "str" in i && !!i.str.trim(),
  )
  return itens.map((p) => {
    const [x, y] = view.convertToViewportPoint(p.transform[4], p.transform[5])
    return {
      texto: p.str.trim(),
      x: x + p.width / 2,
      y: y - p.height / 3,
      altura: p.height,
    }
  })
}

// A margem esquerda escreve "1ª aula" e logo abaixo o horário. Cada separador de turno
// reinicia a numeração — é de lá que saem ordem e turno, não de uma suposição sobre o relógio.
function faixasDaMargem(itens: Item[], esquerda: number): (FaixaLida & { y: number })[] {
  const faixas: (FaixaLida & { y: number })[] = []
  let turno = 0
  let rotulo = 0
  for (const p of itens.filter((i) => i.x < esquerda).sort((a, b) => a.y - b.y)) {
    if (FIM_DE_TURNO.test(p.texto)) {
      turno = Math.min(turno + 1, TURNOS.length - 1)
      rotulo = 0
      continue
    }
    const r = p.texto.match(ROTULO_AULA)
    if (r) {
      rotulo = Number(r[1])
      continue
    }
    const f = p.texto.match(FAIXA_TEXTO)
    if (!f) continue
    const inicio = hora(f[1])
    const fim = hora(f[2])
    if (inicio === fim) continue // separador de turno tem duração zero
    faixas.push({
      ordem: rotulo || (faixas.filter((x) => x.turno === TURNOS[turno]).length + 1),
      turno: TURNOS[turno],
      inicio,
      fim,
      y: p.y,
    })
  }
  return faixas
}

export async function analisarPagina(page: PDFPageProxy): Promise<PaginaLida> {
  const view = page.getViewport({ scale: 1 })
  const items = await textos(page, view)
  const rects = caixas(await page.getOperatorList(), view.transform)
  const base: PaginaLida = { pagina: page.pageNumber, titulo: null, blocos: [], pendencias: [] }

  const cols = DIAS.map((dia) => {
    const cabecalho = items.find((p) => p.texto === dia)
    return cabecalho ? rects.find((r) => dentro(cabecalho, r)) : undefined
  })
  if (cols.some((c) => !c)) {
    return {
      ...base,
      pendencias: ["Cabeçalho da grade não reconhecido."],
      textoOriginal: items.map((i) => i.texto),
    }
  }
  const primeira = cols[0]!
  const esquerda = primeira[0]
  const topoGrade = primeira[3]

  const titulos = items.filter((p) => p.y < primeira[1]).sort((a, b) => b.altura - a.altura)
  const faixas = faixasDaMargem(items, esquerda)
  if (!faixas.length) base.pendencias.push("Faixas de horário não reconhecidas.")

  const usadas = new Set<Item>()
  for (const r of rects) {
    if (r[1] < topoGrade - 0.5) continue
    const dia = cols.findIndex((c) => r[0] >= c![0] - 1 && r[2] <= c![2] + 1)
    const slots = faixas.filter((f) => f.y >= r[1] && f.y < r[3])
    const celula = items
      .filter((p) => dentro(p, r))
      .sort((a, b) => a.y - b.y || a.x - b.x)
    if (dia < 0 || !slots.length || !celula.length) continue
    celula.forEach((p) => usadas.add(p))
    const interpretada = interpretarCelula(
      celula.map((p) => p.texto),
      celula.map((p) => p.y),
    )
    if (!interpretada.disciplina) continue // reunião pedagógica, coordenação: não é aula
    base.blocos.push({
      dia: DIA_CURTO[dia],
      faixas: slots.map(({ ordem, turno, inicio, fim }) => ({ ordem, turno, inicio, fim })),
      disciplina: interpretada.disciplina,
      docentes: interpretada.docentes,
      laboratorio: interpretada.laboratorio,
      linhasOriginais: celula.map((p) => p.texto),
      revisar: interpretada.revisar,
      bbox: r,
    })
  }

  const fimGrade = faixas.length ? Math.max(...faixas.map((f) => f.y)) + 12 : view.height
  const sobras = items
    .filter(
      (p) => p.x >= esquerda && p.y >= topoGrade && p.y < fimGrade && !usadas.has(p),
    )
    .map((p) => p.texto)
  if (sobras.length) base.pendencias.push(`Texto fora de célula: ${sobras.join(" · ")}`)

  base.titulo = titulos[0]?.texto ?? null
  return base
}

export async function extrairDocumento(
  bytes: Uint8Array,
  paginas?: string,
): Promise<ExtracaoDocumento> {
  const leitura = getDocument({ data: bytes, isEvalSupported: false })
  try {
    // Abrir fica DENTRO do try: se o PDF não abre — o caminho de erro mais comum, e o único
    // que um estranho consegue provocar — o destroy() abaixo precisa rodar de qualquer jeito.
    const doc = await leitura.promise
    const alvos = selecionarPaginas(paginas ?? "todas", doc.numPages)
    const paginasLidas: PaginaLida[] = []
    for (const n of alvos) {
      const page = await doc.getPage(n)
      try {
        paginasLidas.push(await analisarPagina(page))
      } finally {
        page.cleanup()
      }
    }
    return { totalPaginas: doc.numPages, paginas: paginasLidas }
  } finally {
    await leitura.destroy()
  }
}
