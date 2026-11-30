import type { horario } from "@aloca/contracts"
import { vi } from "vitest"

export function relogio(dia: string) {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date(`${dia}T12:00:00`))
}

/** As faixas da semente: a importação recusa o PDF com outro horário para a mesma faixa. */
const FAIXAS: Record<string, [string, string][]> = {
  Manhã: [["07:00", "07:50"], ["07:50", "08:40"], ["08:40", "09:30"], ["09:50", "10:40"], ["10:40", "11:30"], ["11:30", "12:20"]],
  Tarde: [["13:00", "13:50"], ["13:50", "14:40"], ["14:40", "15:30"], ["15:50", "16:40"], ["16:40", "17:30"], ["17:30", "18:20"]],
  Noite: [["18:50", "19:40"], ["19:40", "20:30"], ["20:40", "21:30"], ["21:30", "22:20"]],
}

export function linha(parcial: Partial<horario.AulaImportada>): horario.AulaImportada {
  const turno = parcial.turno ?? "Manhã"
  const order = parcial.order ?? 1
  const [inicio, fim] = FAIXAS[turno]?.[order - 1] ?? ["07:00", "07:50"]
  return {
    schoolClass: "941A",
    turno,
    courseAcronym: "DS",
    courseName: "Desenvolvimento de Sistemas",
    nivel: "Técnico integrado",
    dia: "Segunda",
    order,
    inicio,
    fim,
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

