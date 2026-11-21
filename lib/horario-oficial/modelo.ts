export type TurnoNome = "Manhã" | "Tarde" | "Noite"

export type FaixaLida = {
  ordem: number
  turno: TurnoNome
  inicio: string
  fim: string
}

export type BlocoLido = {
  dia: string
  faixas: FaixaLida[]
  disciplina: string | null
  docentes: string[]
  laboratorio: string | null
  linhasOriginais: string[]
  revisar: boolean
  bbox: [number, number, number, number]
}

export type PaginaLida = {
  pagina: number
  titulo: string | null
  blocos: BlocoLido[]
  pendencias: string[]
  textoOriginal?: string[]
}

export type ExtracaoDocumento = {
  totalPaginas: number
  paginas: PaginaLida[]
}
