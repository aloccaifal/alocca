import { OPS, Util, getDocument, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs"
import type { TextItem } from "pdfjs-dist/types/src/display/api.js"
import type { DocumentExtraction, ReadTimeSlot, ReadPage, ShiftName } from "./model"
import { parseCell } from "../official-schedule/cell"
import { selectPages } from "../official-schedule/file"
import { ExtractionCancelled } from "./cancelled"

// Este módulo é puro: pdfjs + geometria. Quem carrega o pdfjs (hoje, o navegador) é quem
// configura GlobalWorkerOptions.workerSrc — ver `leitura.ts`. Assim a mesma extração roda em
// qualquer lugar onde o pdfjs rode, e nada aqui depende de `node:fs`.

type Rect = [number, number, number, number]
type Item = { text: string; x: number; y: number; height: number }

const DAYS = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira"]
const SHORT_DAY = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const SHIFTS: ShiftName[] = ["Manhã", "Tarde", "Noite"]

const TIME = String.raw`\d{1,2}[:h]\d\d`
const SLOT_TEXT = new RegExp(String.raw`^(${TIME})\s*[-–]\s*(${TIME})$`)
const LESSON_LABEL = /^(\d+)\s*ª?\s+aula$/i
const END_SHIFT = /FIM\s+E\s+IN[ÍI]CIO\s+DE\s+TURNO/i

const inside = (p: { x: number; y: number }, r: Rect) =>
  p.x >= r[0] && p.x < r[2] && p.y >= r[1] && p.y < r[3]

const time = (v: string) => v.replace("h", ":").padStart(5, "0")

// O aSc desenha cada célula como um caminho fechado de quatro lados e depois o preenche.
// A célula de vários docentes vem em faixas diagonais, uma cor por docente, preenchidas e
// contornadas (`fillStroke`), todas da altura da célula: com dois docentes, dois triângulos; com
// três, quadriláteros tortos lado a lado. Juntas, as faixas são a célula (a Produção Mecânica I
// da 612C, com três docentes, na página 43 do horário 2026).
export function boxes(ops: { fnArray: number[]; argsArray: unknown[] }, transform: number[]): Rect[] {
  let matrix = transform
  const stack: number[][] = []
  const result: Rect[] = []
  const stripes: Rect[] = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    const op = ops.fnArray[i]
    const args = ops.argsArray[i]
    if (op === OPS.save) stack.push(matrix)
    if (op === OPS.restore) matrix = stack.pop() ?? transform
    if (op === OPS.transform) matrix = Util.transform(matrix, args as number[])
    const paint = ops.fnArray[i + 1]
    if (op !== OPS.constructPath || (paint !== OPS.fill && paint !== OPS.fillStroke)) continue
    const [steps, coords] = args as [number[], number[]]
    const corners = steps.length - 1
    if (
      (corners !== 3 && corners !== 4) ||
      steps[0] !== OPS.moveTo ||
      steps[corners] !== OPS.closePath ||
      !steps.slice(1, corners).every((p) => p === OPS.lineTo)
    )
      continue
    const pts: number[][] = []
    for (let j = 0; j < corners * 2; j += 2)
      pts.push(Util.applyTransform([coords[j], coords[j + 1]], matrix))
    const xs = pts.map((p) => Math.round(p[0] * 100) / 100)
    const ys = pts.map((p) => Math.round(p[1] * 100) / 100)
    const box: Rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    const square = corners === 4 && new Set(xs).size === 2 && new Set(ys).size === 2
    if (square && paint === OPS.fill) result.push(box)
    else if (!square && new Set(ys).size === 2) stripes.push(box)
  }
  return [...result, ...joinStripes(stripes)]
}

/**
 * Junta as faixas da mesma altura que se cruzam na horizontal: cada grupo é uma célula. Faixas que
 * só se encostam na borda são de células vizinhas (dois dias seguidos com vários docentes).
 */
function joinStripes(stripes: Rect[]): Rect[] {
  // Primeiro a faixa de altura (topo e base iguais, com folga de 0,5); dentro dela, da esquerda para a
  // direita. Assim faixas de células vizinhas com alturas quase iguais não se intercalam.
  const bands: Rect[][] = []
  for (const s of stripes) {
    const band = bands.find((b) => Math.abs(b[0][1] - s[1]) < 0.5 && Math.abs(b[0][3] - s[3]) < 0.5)
    if (band) band.push(s)
    else bands.push([s])
  }
  const cells: Rect[] = []
  for (const band of bands) {
    let cell: Rect | null = null
    for (const s of [...band].sort((a, b) => a[0] - b[0])) {
      // Cruza a célula aberta (e não só encosta na borda dela): é a mesma célula.
      if (cell && s[0] < cell[2] - 0.5) {
        cell = [cell[0], Math.min(cell[1], s[1]), Math.max(cell[2], s[2]), Math.max(cell[3], s[3])]
        cells[cells.length - 1] = cell
      } else {
        cell = [...s]
        cells.push(cell)
      }
    }
  }
  return cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

async function textos(page: PDFPageProxy, view: ReturnType<PDFPageProxy["getViewport"]>) {
  const items = (await page.getTextContent()).items.filter(
    (i): i is TextItem => "str" in i && !!i.str.trim(),
  )
  return items.map((p) => {
    const [x, y] = view.convertToViewportPoint(p.transform[4], p.transform[5])
    return {
      text: p.str.trim(),
      x: x + p.width / 2,
      y: y - p.height / 3,
      height: p.height,
    }
  })
}

// A margem esquerda escreve "1ª aula" e logo abaixo o horário. Cada separador de turno
// reinicia a numeração — é de lá que saem ordem e turno, não de uma suposição sobre o relógio.
function marginTimeSlots(items: Item[], left: number): (ReadTimeSlot & { y: number })[] {
  const timeSlots: (ReadTimeSlot & { y: number })[] = []
  let shift = 0
  let label = 0
  for (const p of items.filter((i) => i.x < left).sort((a, b) => a.y - b.y)) {
    if (END_SHIFT.test(p.text)) {
      shift = Math.min(shift + 1, SHIFTS.length - 1)
      label = 0
      continue
    }
    const r = p.text.match(LESSON_LABEL)
    if (r) {
      label = Number(r[1])
      continue
    }
    const f = p.text.match(SLOT_TEXT)
    if (!f) continue
    const start = time(f[1])
    const end = time(f[2])
    if (start === end) continue // separador de turno tem duração zero
    timeSlots.push({
      order: label || (timeSlots.filter((x) => x.turno === SHIFTS[shift]).length + 1),
      turno: SHIFTS[shift],
      inicio: start,
      fim: end,
      y: p.y,
    })
  }
  return timeSlots
}

export async function analyzePage(page: PDFPageProxy): Promise<ReadPage> {
  const view = page.getViewport({ scale: 1 })
  const items = await textos(page, view)
  const rects = boxes(await page.getOperatorList(), view.transform)
  const base: ReadPage = { pagina: page.pageNumber, title: null, blocks: [], pending: [] }

  const cols = DAYS.map((day) => {
    const header = items.find((p) => p.text === day)
    return header ? rects.find((r) => inside(header, r)) : undefined
  })
  if (cols.some((c) => !c)) {
    return {
      ...base,
      pending: ["Cabeçalho da grade não reconhecido."],
      originalText: items.map((i) => i.text),
    }
  }
  const first = cols[0]!
  const left = first[0]
  const gridTop = first[3]

  const titles = items.filter((p) => p.y < first[1]).sort((a, b) => b.height - a.height)
  const timeSlots = marginTimeSlots(items, left)
  if (!timeSlots.length) base.pending.push("Faixas de horário não reconhecidas.")

  const used = new Set<Item>()
  for (const r of rects) {
    if (r[1] < gridTop - 0.5) continue
    const day = cols.findIndex((c) => r[0] >= c![0] - 1 && r[2] <= c![2] + 1)
    const slots = timeSlots.filter((f) => f.y >= r[1] && f.y < r[3])
    const cell = items
      .filter((p) => inside(p, r))
      .sort((a, b) => a.y - b.y || a.x - b.x)
    if (day < 0 || !slots.length || !cell.length) continue
    cell.forEach((p) => used.add(p))
    const parsed = parseCell(
      cell.map((p) => p.text),
      cell.map((p) => p.y),
    )
    if (!parsed.disciplina) continue // reunião pedagógica, coordenação: não é aula
    base.blocks.push({
      dia: SHORT_DAY[day],
      timeSlots: slots.map(({ order, turno, inicio, fim }) => ({ order, turno, inicio, fim })),
      disciplina: parsed.disciplina,
      teachers: parsed.teachers,
      lab: parsed.lab,
      originalRows: cell.map((p) => p.text),
      review: parsed.review,
      bbox: r,
    })
  }

  const gridEnd = timeSlots.length ? Math.max(...timeSlots.map((f) => f.y)) + 12 : view.height
  const leftovers = items
    .filter(
      (p) => p.x >= left && p.y >= gridTop && p.y < gridEnd && !used.has(p),
    )
    .map((p) => p.text)
  if (leftovers.length) base.pending.push(`Texto fora de célula: ${leftovers.join(" · ")}`)

  base.title = titles[0]?.text ?? null
  return base
}

export { ExtractionCancelled }

export type ExtractionOptions = {
  /** Chamado uma vez por página lida — é o que a barra de progresso mostra, nada simulado. */
  onProgress?: (p: { pagesRead: number; total: number; title: string | null }) => void
  /** Interrompe entre páginas: o `finally` abaixo cuida de liberar o documento. */
  signal?: AbortSignal
}

export async function extractDocument(
  bytes: Uint8Array,
  pages?: string,
  options?: ExtractionOptions,
): Promise<DocumentExtraction> {
  const reading = getDocument({ data: bytes, isEvalSupported: false })
  try {
    // Abrir fica DENTRO do try: se o PDF não abre — o caminho de erro mais comum, e o único
    // que um estranho consegue provocar — o destroy() abaixo precisa rodar de qualquer jeito.
    const doc = await reading.promise
    const targets = selectPages(pages ?? "todas", doc.numPages)
    const pagesRead: ReadPage[] = []
    for (const n of targets) {
      if (options?.signal?.aborted) throw new ExtractionCancelled("Leitura do PDF cancelada.")
      const page = await doc.getPage(n)
      let parsed: ReadPage
      try {
        parsed = await analyzePage(page)
        pagesRead.push(parsed)
      } finally {
        page.cleanup()
      }
      options?.onProgress?.({
        pagesRead: pagesRead.length,
        total: targets.length,
        title: parsed.title,
      })
      // Sem ceder a thread aqui de propósito: medido no navegador, o laço de 185 páginas já
      // roda em tarefas curtas (<50 ms) porque o pdfjs faz o parse no worker. O que bloqueia
      // ~1,3 s é a tela de conferência montando as linhas — corrigir isso é paginação de lista,
      // não este laço. `setTimeout(0)` a cada página mediu zero de efeito e ficou de fora.
    }
    return { totalPages: doc.numPages, paginas: pagesRead }
  } finally {
    await reading.destroy()
  }
}
