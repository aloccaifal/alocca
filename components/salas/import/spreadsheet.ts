/**
 * Importação por planilha, em CSV.
 *
 * O motor é um só para todos os cadastros: cada cadastro descreve as colunas que
 * espera (`campos`), como ler uma linha bruta (`ler`), o que torna uma linha
 * gravável (`validar`) e como escrevê-la (`gravar`). A tela só mostra: nada entra
 * no cadastro antes da conferência, e linha com problema não é gravada — nem
 * arrasta as válidas junto.
 *
 * Lê CSV (separador vírgula ou ponto e vírgula, aspas duplas, BOM) e escreve a
 * planilha modelo no mesmo formato, para a pessoa baixar, preencher e trazer de
 * volta sem precisar de outro programa.
 */

export type CampoPlanilha = {
  chave: string
  /** Título da coluna como ele aparece na linha 1 da planilha. */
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

export type ConfigImportacao<L> = {
  titulo: string
  /** Nome do arquivo modelo gerado. */
  arquivoModelo: string
  /** O que identifica o registro, na frase de ajuda: "o código da sala". */
  chave?: string
  instrucoes: string[]
  campos: CampoPlanilha[]
  /** Linhas brutas do exemplo, para a tela ensinar o formato sem arquivo. */
  exemplo: Record<string, string | number>[]
  ler(bruta: Record<string, string>): L
  validar(linha: L, indice: number, todas: L[]): LinhaValidada
  colunas: string[]
  /** O que cada coluna da prévia mostra, já em texto. */
  celulas(linha: L): string[]
  /** `arquivo` é o nome do que foi enviado — quem grava versão precisa dele. */
  gravar(linhas: L[], arquivo: string): void
  /** Frases curtas sobre o conjunto, mostradas acima da prévia. */
  resumo?(validas: L[]): string[]
}

export type LinhaPlanilha = { n: number; bruta: Record<string, string> }

export type LinhaConferida<L> = { n: number; linha: L; resultado: LinhaValidada }

export type ResultadoLeitura =
  | { linhas: LinhaPlanilha[]; erro?: undefined }
  | { erro: string; linhas?: undefined }

/** Título comparado sem acento, sem o que está entre parênteses e sem asterisco. */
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

/** Número de planilha aceita vírgula decimal; vazio é ausência, "abc" é problema. */
export function numeroPl(valor: unknown): number | null {
  const s = textoPl(valor)
  if (!s) return null
  const n = Number(s.replace(",", "."))
  return Number.isFinite(n) ? n : Number.NaN
}

/** dd/mm/aaaa ou aaaa-mm-dd; o que não é data vira a palavra "inválida". */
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

/** "quarta-feira", "Quarta", "quarta feira" → 3, 0-based como no resto do sistema. */
export function diaPl(valor: unknown): number {
  const s = normalizarTitulo(valor).replace("-feira", "").replace(" feira", "")
  return DIAS_NORMALIZADOS.indexOf(s)
}

/** Linha repetida dentro da própria planilha: a tela aponta a linha anterior. */
export function repetidaAntes<L>(todas: L[], indice: number, chave: (l: L) => string): number {
  const k = chave(todas[indice])
  for (let i = 0; i < indice; i++) if (chave(todas[i]) === k) return i + 2
  return 0
}

/**
 * Parser de CSV sem dependência: aspas duplas escapadas duplicando-as, campo
 * pulando linha dentro de aspas, separador escolhido na primeira linha (o
 * Excel brasileiro salva com ponto e vírgula).
 */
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

/** Casa os títulos da planilha com os campos esperados e monta as linhas. */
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

/** Confere todas as linhas e separa o que pode ser gravado do que tem problema. */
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

/**
 * A planilha modelo: títulos e as linhas de exemplo, nada mais. Instrução em CSV
 * seria linha a apagar antes de subir — ela fica na própria tela, ao lado do
 * botão que baixa o arquivo.
 */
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

function csvCell(valor: string): string {
  return /[";\n,]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor
}
