/**
 * Contratos dos arquivos e documentos (fase I; S11; arquitetura, A6 e A9):
 * o anexo de autorização da reserva (UC34, RF081), a exportação do mapa de
 * salas (UC40, RF064), as placas das salas (UC43, RF066) e o formulário de
 * vistoria para impressão (UC26, RF016).
 *
 * O arquivo enviado chega ao serviço como `File` (formulário e ação de
 * servidor) ou `Buffer` (servidor). O documento gerado volta como
 * `ArquivoGerado`, com o nome, o tipo de mídia e o conteúdo.
 *
 * As formas de cada documento (`Placa`, `FormularioImpresso`) são o que o pacote
 * de documentos desenha. A tela pode usar os mesmos componentes na prévia.
 */
import { z } from "zod"

import { id } from "./common"
import type { MapaDoSemestre } from "./map"
import type { TipoDeSala } from "./registry"

export { type ArquivoGerado, TIPO_XLSX } from "./imports"

export const TIPO_PDF = "application/pdf"
export const TIPO_CSV = "text/csv; charset=utf-8"

// ---------------------------------------------------------------------------
// Anexo da reserva (UC34; RF081; RNF015)
// ---------------------------------------------------------------------------

/**
 * Os formatos aceitos no anexo, pela extensão gravada. O documento de
 * autorização é um ofício ou um despacho: chega em PDF ou fotografado.
 * O tipo é conferido pelo conteúdo do arquivo, não pelo nome.
 */
export const TIPOS_DE_ANEXO = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
} as const
export type FormatoDoAnexo = keyof typeof TIPOS_DE_ANEXO

/** Até 10 MB: um ofício digitalizado tem algumas centenas de KB. */
export const TAMANHO_MAXIMO_DO_ANEXO = 10 * 1024 * 1024

function tamanho(arquivo: File | Uint8Array) {
  return arquivo instanceof Uint8Array ? arquivo.byteLength : arquivo.size
}

/** O documento de autorização: `File` no formulário e na ação de servidor, `Buffer` no servidor (S11). */
export const arquivoDoAnexo = z
  .custom<File | Uint8Array>(
    (valor) => valor instanceof Uint8Array || (typeof File !== "undefined" && valor instanceof File),
    "Envie o documento em PDF, PNG ou JPG.",
  )
  .refine((valor) => tamanho(valor) > 0, "O arquivo está vazio.")
  .refine((valor) => tamanho(valor) <= TAMANHO_MAXIMO_DO_ANEXO, "O arquivo passa de 10 MB: envie uma versão menor.")

/**
 * Só a reserva da data, ou a série de hoje em diante, como na alteração.
 * Anexar à data não tira a reserva da série: o uso da sala não muda.
 */
export const escopoDoAnexo = z.enum(["data", "serie"]).default("data")

export const anexarArquivo = z.object({ reservaId: id, arquivo: arquivoDoAnexo, escopo: escopoDoAnexo })
export type AnexarArquivo = z.input<typeof anexarArquivo>

export const removerAnexo = z.object({ reservaId: id, escopo: escopoDoAnexo })
export type RemoverAnexo = z.input<typeof removerAnexo>

export const lerAnexo = z.object({ reservaId: id })

/** O anexo gravado: as reservas que passaram a tê-lo, o tipo e o tamanho em bytes. */
export interface AnexoGravado {
  reservaIds: number[]
  tipo: string
  tamanho: number
}

// ---------------------------------------------------------------------------
// Exportação do mapa (UC40; RF062 a RF064; RNF006, RNF009)
// ---------------------------------------------------------------------------

export const FORMATOS_DO_MAPA = ["pdf", "xlsx", "csv"] as const
export type FormatoDoMapa = (typeof FORMATOS_DO_MAPA)[number]

export const ROTULO_DO_FORMATO: Readonly<Record<FormatoDoMapa, string>> = {
  pdf: "PDF para imprimir",
  xlsx: "Planilha (XLSX)",
  csv: "Planilha (CSV UTF-8)",
}

/** O mapa inteiro ou filtrado por bloco, curso ou turno, no formato pedido (RF064). */
export const exportarMapa = z.object({
  semestreId: id,
  blocoId: id.optional(),
  cursoId: id.optional(),
  turnoId: z.number().int().min(1).optional(),
  formato: z.enum(FORMATOS_DO_MAPA, "Escolha PDF, XLSX ou CSV."),
})
export type ExportarMapa = z.input<typeof exportarMapa>

/** O que o documento do mapa recebe: o mapa já filtrado e o texto do filtro. */
export interface MapaParaExportar {
  mapa: MapaDoSemestre
  /** "Bloco de Química · Noite", ou vazio no mapa completo. */
  filtro: string
  /** Dia da geração, `aaaa-mm-dd`. */
  geradoEm: string
}

// ---------------------------------------------------------------------------
// Placas das salas (UC43; RF066)
// ---------------------------------------------------------------------------

/** Uma sala, ou todas as salas ativas (de um bloco, se pedido), uma placa por página. */
export const gerarPlacas = z
  .object({
    semestreId: id,
    salaId: id.optional(),
    blocoId: id.optional(),
    /** Várias salas: só as que têm aula ou uso fixo na semana. A sala pedida pelo id sai sempre. */
    soComUso: z.boolean().optional(),
  })
  .refine((p) => p.salaId === undefined || p.blocoId === undefined, {
    message: "Escolha uma sala ou um bloco, não os dois.",
    path: ["blocoId"],
  })
export type GerarPlacas = z.input<typeof gerarPlacas>

/** O que ocupa a sala numa faixa da semana típica. */
export type UsoNaPlaca =
  | { tipo: "aula"; disciplina: string; docentes: string[]; turma: string }
  | { tipo: "uso_fixo"; atividade: string }

/** Por que a faixa livre está livre (RF068): a turma da sala em laboratório, numa disciplina fora da sala, em outra sala ou com aula vaga. */
export interface LivreNaPlaca {
  rotulo: string
  detalhe: string
}

export interface FaixaDaPlaca {
  ordem: number
  inicio: string
  fim: string
  /** Os usos de cada dia, na ordem de `Placa.dias`. Vazio é a sala livre. */
  usos: UsoNaPlaca[][]
  /** Em cada dia sem uso, por que a faixa está livre; `null` é livre sem turma da sala. */
  livres?: (LivreNaPlaca | null)[]
}

export interface Placa {
  sala: {
    codigo: string
    bloco: string
    /** 0 é o térreo. */
    andar: number
    tipo: TipoDeSala
    capacidade: number | null
  }
  semestre: string
  /** 1 é segunda; o sábado entra quando o semestre tem aula nele. */
  dias: number[]
  turnos: { nome: string; faixas: FaixaDaPlaca[] }[]
}

export interface PlacasParaImprimir {
  placas: Placa[]
  /** A última versão divulgada do mapa, para o rodapé; `null` sem versão. */
  versaoDoMapa: number | null
  /** Dia da geração, `aaaa-mm-dd`. */
  geradasEm: string
}

// ---------------------------------------------------------------------------
// Formulário de vistoria (UC26; RF016)
// ---------------------------------------------------------------------------

export const gerarFormularioDeVistoria = z.object({ semestreId: id, blocoId: id })
export type GerarFormularioDeVistoria = z.input<typeof gerarFormularioDeVistoria>

export interface ValorAnterior {
  totalPresente: number
  comProblema: number
}

export interface SalaDoFormulario {
  codigo: string
  tipo: TipoDeSala
  /** A última vistoria concluída da sala, de onde vêm os valores entre parênteses. */
  vistoriaAnterior: { semestre: string; data: string | null } | null
  cadeiras: ValorAnterior | null
  /** Os itens do formulário, em ordem; `null` é o item que a sala não tinha. */
  itens: { nome: string; anterior: ValorAnterior | null }[]
}

export interface FormularioImpresso {
  bloco: { sigla: string; nome: string }
  semestre: string
  /** Os itens do catálogo que estão no formulário, em ordem. */
  itens: string[]
  /** As salas ativas do bloco por andar; 0 é o térreo. */
  andares: { andar: number; salas: SalaDoFormulario[] }[]
  /** Dia da geração, `aaaa-mm-dd`. */
  geradoEm: string
}
