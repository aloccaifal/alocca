/**
 * Onze pendências como o serviço as devolve, para os testes das telas: três turmas sem sala,
 * uma acima da capacidade, seis aulas sem sala e uma turma sem estimativa.
 */
import type { alocacao } from "@aloca/contracts"

import { pendenciaDaTela } from "./server-adapter"

const DS = { sigla: "DS", nome: "Desenvolvimento de Sistemas" }
const EDI = { sigla: "EDI", nome: "Edificações" }
const ECV = { sigla: "ECV", nome: "Engenharia Civil" }
const TUR = { sigla: "TUR", nome: "Gestão de Turismo" }
const QUI = { sigla: "QUI", nome: "Química" }

const p = (
  tipo: alocacao.TipoDePendencia,
  turma: [number, string],
  curso: alocacao.Pendencia["curso"],
  turno: string,
  detalhe: string,
  aulaId: number | null = null,
): alocacao.Pendencia => ({ tipo, turma: { id: turma[0], nome: turma[1] }, curso, turno, detalhe, aulaId, eventualidade: null })

export const pendenciasDoServico: alocacao.Pendencia[] = [
  p("turma_sem_sala", [1, "911C Manhã"], DS, "Manhã", "2 aulas esperam a sala de referência"),
  p("turma_sem_sala", [2, "913C Manhã"], DS, "Manhã", "3 aulas esperam a sala de referência"),
  p("turma_sem_sala", [3, "TUR1 Noite"], TUR, "Noite", "1 aula espera a sala de referência"),
  p("acima_da_capacidade", [4, "ECV3 Noite"], ECV, "Noite", "45 alunos para 40 cadeiras na BPRI-2-17"),
  p("aula_sem_sala", [1, "911C Manhã"], DS, "Tarde", "Projeto Integrador, quinta-feira, 1ª e 2ª aula (contraturno)", 11),
  p("aula_sem_sala", [5, "211C Manhã"], EDI, "Tarde", "Desenho Técnico, segunda-feira, 1ª e 2ª aula (contraturno)", 12),
  p("aula_sem_sala", [6, "912C Manhã"], DS, "Manhã", "Física, quinta-feira, 2ª aula (sem sala livre)", 13),
  p("aula_sem_sala", [7, "711C Manhã"], QUI, "Tarde", "Química Orgânica, sexta-feira, 3ª e 4ª aula (contraturno)", 14),
  p("aula_sem_sala", [8, "922C Manhã"], DS, "Tarde", "Projeto Integrador, sexta-feira, 1ª e 2ª aula (contraturno)", 15),
  p("aula_sem_sala", [9, "311C Manhã"], EDI, "Manhã", "Cálculo, terça-feira, 3ª aula (sem sala livre)", 16),
  p("sem_estimativa", [3, "TUR1 Noite"], TUR, "Noite", "Sem estimativa de alunos"),
]

export const pendenciasDeExemplo = pendenciasDoServico.map(pendenciaDaTela)

/** As turmas das pendências, como a tela as recebe para ligar as da importação. */
export const turmasDeExemplo = [
  ...new Map(pendenciasDoServico.map((x) => [x.turma.id, x.turma])).values(),
]
