import type { horario } from "@aloca/contracts"
import { vi } from "vitest"

export function relogio(dia: string) {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date(`${dia}T12:00:00`))
}

export function linha(parcial: Partial<horario.AulaImportada>): horario.AulaImportada {
  return {
    schoolClass: "941A",
    turno: "Manhã",
    courseAcronym: "DS",
    courseName: "Desenvolvimento de Sistemas",
    nivel: "Técnico integrado",
    dia: "Segunda",
    order: 1,
    inicio: "07:00",
    fim: "07:50",
    disciplina: "Matemática",
    docente: "Sílvia Moura",
    lab: null,
    ...parcial,
  }
}

/** Duas turmas pequenas: 941A com Matemática (2 faixas na Segunda) e Física; 941B com Química. */
export function horarioBase(): horario.AulaImportada[] {
  return [
    linha({ order: 1 }),
    linha({ order: 2 }),
    linha({ dia: "Terça", order: 3, disciplina: "Física", docente: "Ana Ribeiro" }),
    linha({ schoolClass: "941B", dia: "Quarta", order: 2, disciplina: "Química", docente: "Carlos Dias" }),
  ]
}

export function payload(lessons: horario.AulaImportada[], extra: Partial<horario.ImportacaoDoHorario> = {}): horario.ImportacaoDoHorario {
  return {
    semesterCode: "2026.2",
    semesterStart: "2026-08-03",
    semesterEnd: "2026-12-18",
    arquivo: "horario_2026.2.pdf",
    formato: "pdf",
    escopo: "completo",
    lessons,
    ...extra,
  }
}

