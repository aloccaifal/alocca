/**
 * A semente do teste de usabilidade (`packages/database/src/seeds/usability-test-data.ts`)
 * contra o horário oficial real de 2026, lido como a tela lê: todo curso do PDF
 * acha o curso da semente, menos o "SUBSEQUENTE EM ELETROTÉNICA" (o erro de
 * digitação do PDF, que a tela sugere associar), todo laboratório acha uma sala
 * pelo nome no horário, e as turmas das tarefas entram.
 *
 * O PDF (185 páginas) não está no repositório. O teste só roda com a variável
 * HORARIO_PDF_COMPLETO apontando para ele.
 */
import { readFile } from "node:fs/promises"

import { cadastros } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { lerDadosDoPrototipo } from "../../packages/database/src/seeds/prototype"
import { FAIXAS_PADRAO } from "../../packages/database/src/seeds/time-slots"
import { CURSOS_DO_TESTE, LABORATORIOS_DO_TESTE } from "../../packages/database/src/seeds/usability-test-data"
import { type ConversionContext, convertPages } from "./converter"
import { extractDocument } from "./extractor"

const pdf = process.env.HORARIO_PDF_COMPLETO

/** O contexto que a tela monta do banco recém-semeado: os cursos, as faixas padrão, as disciplinas fora e nenhuma turma. */
function contextoDaSemente(): ConversionContext {
  const turnos = { 1: "Manhã", 2: "Tarde", 3: "Noite" } as const
  const timeSlots = Object.fromEntries(
    Object.entries(FAIXAS_PADRAO).map(([turnoId, faixas]) => [
      turnos[Number(turnoId) as 1 | 2 | 3],
      faixas.map(([inicio], i) => ({ periodo: i + 1, horario: `${Number(inicio.slice(0, 2))}h${inicio.slice(3, 5)}` })),
    ]),
  ) as ConversionContext["timeSlots"]
  return {
    courses: CURSOS_DO_TESTE.map((c) => ({
      sigla: c.sigla,
      nome: c.nome,
      nivel: cadastros.ROTULO_DO_NIVEL_DE_ENSINO[c.nivel] as ConversionContext["courses"][number]["nivel"],
      bloco: c.bloco,
      inativo: false,
    })),
    classes: [],
    timeSlots,
    subjectsOutside: lerDadosDoPrototipo().disciplinasFora,
  }
}

describe.skipIf(!pdf)("semente do teste de usabilidade contra o PDF real de 2026", () => {
  it("casa os cursos, os laboratórios e as turmas das tarefas", async () => {
    const extraction = await extractDocument(new Uint8Array(await readFile(pdf!)))
    const result = convertPages(extraction.paginas, contextoDaSemente())
    expect(extraction.totalPages).toBe(185)

    // Cursos: só o do erro de digitação fica sem curso.
    const semCurso = new Set(result.classes.filter((t) => t.courseAcronym === null).map((t) => t.courseInPdf))
    expect([...semCurso]).toEqual(["SUBSEQUENTE EM ELETROTÉNICA"])

    // Laboratórios: todo nome que o PDF cita tem sala, menos a célula mal separada já conhecida.
    const salas = new Set(
      [...LABORATORIOS_DO_TESTE.map((l) => l.nomeNoHorario), ...lerDadosDoPrototipo().salas.flatMap((s) => (s.lab ? [s.lab] : []))].map((n) =>
        n.toLowerCase(),
      ),
    )
    const citados = new Set(
      result.lessons.flatMap((c) => (c.groups ?? [{ lab: c.lab }]).flatMap((g) => (g.lab ? g.lab.split(" / ") : []))),
    )
    const semSala = [...citados].filter((n) => !salas.has(n.toLowerCase()) && !n.includes("JACKSIEL"))
    expect(semSala).toEqual([])

    // As turmas das tarefas: a 911C (sala de referência) e a aula de contraturno da 222C.
    expect(result.classes.find((t) => t.codigo === "911C")?.courseAcronym).toBe("DS")
    expect(result.classes.filter((t) => t.codigo === "222C").every((t) => t.courseAcronym === "EDI")).toBe(true)
    const contraturno = result.lessons.filter(
      (c) => c.lesson.codigo === "222C" && c.lesson.turno === "Manhã" && c.lesson.dia === "Quinta" && /SEGURAN/i.test(c.lesson.disciplina),
    )
    expect(contraturno.map((c) => c.lesson.faixa).sort()).toEqual([1, 2])
  }, 120_000)
})
