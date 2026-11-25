/**
 * O cadastro de exemplo para os testes do leitor do PDF: os cursos, as turmas, as faixas e as disciplinas
 * fora da sala do fixture. Na tela, o contexto vem do banco (`lerContextoDaConversao`).
 */
import { horariosPorTurno } from "@/components/classes/detail-data"
import { turmas } from "@/components/classes/classes-data"
import { cursosCadastro, disciplinasForaIniciais } from "@/components/registry/registry-data"

import type { ConversionContext } from "../converter"

export function contextoDeExemplo(): ConversionContext {
  return {
    courses: cursosCadastro,
    classes: turmas.map((t) => ({ codigo: t.codigo, curso: t.curso, turno: t.turno })),
    timeSlots: horariosPorTurno,
    subjectsOutside: disciplinasForaIniciais,
  }
}
