import type { Sala, SituacaoSala } from "../allocation/rooms-data"
import type { Turma } from "../classes/classes-data"

export type SituacaoVisivel = SituacaoSala | "Indisponível"

export type FiltroSalasCadastro = {
  termo: string

  bloco: string

  tipo: string

  situacao: string
}

export const filtroSalasCadastroPadrao: FiltroSalasCadastro = {
  termo: "",
  bloco: "",
  tipo: "",
  situacao: "",
}

export function situacaoVisivel(sala: Sala): SituacaoVisivel {
  if (sala.situacao !== "Ativa") return sala.situacao
  return sala.indisponivel ? "Indisponível" : "Ativa"
}

export function filtrarSalas(
  salas: Sala[],
  filtro: FiltroSalasCadastro,
): Sala[] {
  const termo = filtro.termo.trim().toLowerCase()
  return salas.filter((sala) => {
    if (filtro.bloco && sala.bloco !== filtro.bloco) return false
    if (filtro.tipo && sala.tipo !== filtro.tipo) return false
    if (filtro.situacao && situacaoVisivel(sala) !== filtro.situacao) return false
    if (termo && !sala.codigo.toLowerCase().includes(termo)) return false
    return true
  })
}

export function turmasDaSala(codigo: string, turmas: Turma[]): Turma[] {
  return turmas.filter((t) => t.sala === codigo)
}
