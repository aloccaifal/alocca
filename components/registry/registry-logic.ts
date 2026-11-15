import type { Sala, SituacaoSala } from "../allocation/rooms-data"
import { ocupacaoDaSala, reservasDaSala } from "../calendar/occupancy-logic"
import type { Reserva } from "../calendar/occupancy-data"
import { diaLetivo, diaSemAulaNa, somarDias } from "../calendar/calendar-logic"
import { ordemTurno, type Turma, type Turno } from "../classes/classes-data"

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

export type UsoAtingido = { rotulo: string; faixas: number }

export function usosAtingidos(
  codigo: string,
  de: string,
  ate: string,
  turmas: Turma[],
): { aulas: UsoAtingido[]; reservas: Reserva[] } {
  const contas = new Map<string, number>()
  if (ate >= de) {
    for (let data = de; data <= ate; data = somarDias(data, 1)) {
      if (!diaLetivo(data) || diaSemAulaNa(data)) continue
      for (const turno of ordemTurno as Turno[]) {
        for (const celula of ocupacaoDaSala(codigo, turno, data, turmas)) {
          if (celula.tipo !== "aula" && celula.tipo !== "fixo") continue
          const rotulo =
            celula.tipo === "fixo" ? `Uso fixo: ${celula.texto}` : celula.texto
          contas.set(rotulo, (contas.get(rotulo) ?? 0) + 1)
        }
      }
    }
  }
  return {
    aulas: [...contas.entries()]
      .map(([rotulo, faixas]) => ({ rotulo, faixas }))
      .sort((a, b) => b.faixas - a.faixas || a.rotulo.localeCompare(b.rotulo)),
    reservas: reservasDaSala(codigo).filter(
      (r) => r.situacao === "Ativa" && r.data >= de && r.data <= ate,
    ),
  }
}
