export type ShiftName = "Manhã" | "Tarde" | "Noite"

export type ReadTimeSlot = {
  order: number
  turno: ShiftName
  inicio: string
  fim: string
}

export type ReadBlock = {
  dia: string
  timeSlots: ReadTimeSlot[]
  disciplina: string | null
  teachers: string[]
  lab: string | null
  originalRows: string[]
  review: boolean
  bbox: [number, number, number, number]
}

export type ReadPage = {
  pagina: number
  title: string | null
  blocks: ReadBlock[]
  pending: string[]
  originalText?: string[]
}

export type DocumentExtraction = {
  totalPages: number
  paginas: ReadPage[]
}
