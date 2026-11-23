export type CampoPlanilha = {
  chave: string

  titulo: string
  obrigatorio?: boolean
  instrucao?: string
  exemplo?: string | number
}

export type LinhaValidada = {
  acao?: "inclui" | "atualiza"
  problema?: string
  nota?: string
}

export type ResultadoDaGravacao = {
  mensagem?: string
  erro?: string
  recusadas?: { linha: string; motivo: string }[]
}

export type ConfigImportacao<L> = {
  titulo: string

  arquivoModelo: string

  chave?: string
  instrucoes: string[]
  campos: CampoPlanilha[]

  exemplo: Record<string, string | number>[]
  ler(bruta: Record<string, string>): L
  validar(linha: L, indice: number, todas: L[]): LinhaValidada
  colunas: string[]

  celulas(linha: L): string[]

  /**
   * Grava as linhas válidas. Pode ser assíncrona (gravação no servidor): então o diálogo espera,
   * e o retorno diz o que mostrar (`erro` mantém o diálogo aberto; `recusadas` lista o que ficou de fora).
   */
  gravar(linhas: L[], arquivo: string): void | ResultadoDaGravacao | Promise<void | ResultadoDaGravacao>

  resumo?(validas: L[]): string[]
}

export type LinhaPlanilha = { n: number; bruta: Record<string, string> }

export type LinhaConferida<L> = { n: number; linha: L; resultado: LinhaValidada }

export type ResultadoLeitura =
  | { linhas: LinhaPlanilha[]; erro?: undefined }
  | { erro: string; linhas?: undefined }

export function normalizarTitulo(valor: unknown): string {
  return String(valor ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function textoPl(valor: unknown): string {
  return valor == null ? "" : String(valor).trim()
}

export function numeroPl(valor: unknown): number | null {
  const s = textoPl(valor)
  if (!s) return null
  const n = Number(s.replace(",", "."))
  return Number.isFinite(n) ? n : Number.NaN
}

export function dataPl(valor: unknown): string | null {
  const s = textoPl(valor)
  if (!s) return null
  const brasileira = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (brasileira) {
    return `${brasileira[3]}-${brasileira[2].padStart(2, "0")}-${brasileira[1].padStart(2, "0")}`
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "inválida"
}

const TURNO_POR_NOME: Record<string, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
}

export function turnoPl(valor: unknown): string | null {
  return TURNO_POR_NOME[normalizarTitulo(valor)] ?? null
}

const DIAS_NORMALIZADOS = ["segunda", "terca", "quarta", "quinta", "sexta"]

export function diaPl(valor: unknown): number {
  const s = normalizarTitulo(valor).replace("-feira", "").replace(" feira", "")
  return DIAS_NORMALIZADOS.indexOf(s)
}

export function repetidaAntes<L>(todas: L[], indice: number, chave: (l: L) => string): number {
  const k = chave(todas[indice])
  for (let i = 0; i < indice; i++) if (chave(todas[i]) === k) return i + 2
  return 0
}

export function parseCsv(texto: string, separador?: string): string[][] {
  const textoLimpo = texto.replace(/^\uFEFF/, "")
  const sep = separador ?? (primeiroLinha(textoLimpo).split(";").length > primeiroLinha(textoLimpo).split(",").length ? ";" : ",")
  const linhas: string[][] = []
  let campo = ""
  let linha: string[] = []
  let dentroDeAspas = false

  const fechaCampo = () => {
    linha.push(campo)
    campo = ""
  }
  const fechaLinha = () => {
    fechaCampo()
    linhas.push(linha)
    linha = []
  }

  for (let i = 0; i < textoLimpo.length; i++) {
    const c = textoLimpo[i]
    if (dentroDeAspas) {
      if (c === '"') {
        if (textoLimpo[i + 1] === '"') {
          campo += '"'
          i++
        } else {
          dentroDeAspas = false
        }
      } else {
        campo += c
      }
      continue
    }
    if (c === '"' && campo === "") {
      dentroDeAspas = true
    } else if (c === sep) {
      fechaCampo()
    } else if (c === "\r") {
      continue
    } else if (c === "\n") {
      fechaLinha()
    } else {
      campo += c
    }
  }
  if (campo !== "" || linha.length) fechaLinha()
  return linhas.filter((l) => l.some((c) => c.trim() !== ""))
}

function primeiroLinha(texto: string): string {
  return texto.replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? ""
}

export function lerPlanilha<L>(
  texto: string,
  cfg: ConfigImportacao<L>,
): ResultadoLeitura {
  const linhasBrutas = parseCsv(texto)
  if (!linhasBrutas.length) return { erro: "A planilha está vazia." }
  const cabecalhos = linhasBrutas[0].map(normalizarTitulo)
  const indice: Record<string, number> = {}
  const faltam: string[] = []
  for (const campo of cfg.campos) {
    const achado = cabecalhos.indexOf(normalizarTitulo(campo.titulo))
    if (achado > -1) indice[campo.chave] = achado
    else if (campo.obrigatorio) faltam.push(campo.titulo)
  }
  if (faltam.length) {
    return {
      erro: `A planilha não tem ${faltam.length > 1 ? "as colunas " : "a coluna "}${faltam.join(", ")}. Use a planilha modelo, sem mudar os títulos da linha 1.`,
    }
  }
  const linhas: LinhaPlanilha[] = []
  linhasBrutas.slice(1).forEach((bruta, i) => {
    const registro: Record<string, string> = {}
    for (const campo of cfg.campos) {
      registro[campo.chave] = indice[campo.chave] != null ? (bruta[indice[campo.chave]] ?? "") : ""
    }
    linhas.push({ n: i + 2, bruta: registro })
  })
  if (!linhas.length) return { erro: "A planilha não tem linhas preenchidas abaixo dos títulos." }
  return { linhas }
}

export function conferirLinhas<L>(
  cfg: ConfigImportacao<L>,
  linhas: LinhaPlanilha[],
): LinhaConferida<L>[] {
  const lidas = linhas.map((l) => cfg.ler(l.bruta))
  return linhas.map((linha, i) => ({
    n: linha.n,
    linha: lidas[i],
    resultado: cfg.validar(lidas[i], i, lidas) ?? {},
  }))
}

export function linhasValidas<L>(conferidas: LinhaConferida<L>[]): L[] {
  return conferidas.filter((c) => !c.resultado.problema).map((c) => c.linha)
}

export function planilhaModelo<L>(cfg: ConfigImportacao<L>): string {
  const tituloColuna = (c: CampoPlanilha) => `${c.titulo}${c.obrigatorio ? " *" : ""}`
  return [
    cfg.campos.map(tituloColuna),
    ...cfg.exemplo.map((bruta) =>
      cfg.campos.map((c) => (bruta[c.chave] == null ? "" : String(bruta[c.chave]))),
    ),
  ]
    .map((l) => l.map(csvCell).join(","))
    .join("\n")
}

export function csvCell(valor: string): string {
  return /[";\n,]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor
}
