import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"

import { convertPages } from "../official-schedule/converter"
import { contextoDeExemplo } from "./fixtures/contexto"
import { fixturePath, fixtureAvailable } from "./fixtures/path"
import { extractDocument } from "../official-schedule/extractor"

const has = fixtureAvailable()
if (!has) console.warn("sem fixtures/schedule-excerpt.pdf — veja fixtures/generate.md")

// A extração passou a rodar no navegador; aqui ela roda no Node, sobre o mesmo recorte real,
// para a lógica de grade e a conversão continuarem provadas contra o documento de verdade.
async function extract(pages = "todas") {
  const pdf = await readFile(fixturePath())
  return extractDocument(new Uint8Array(pdf), pages)
}

describe.skipIf(!has)("ponta a ponta: extrator e conversor no recorte real", () => {
  it("converte o recorte em aulas do modelo, sem perder página", async () => {
    const extraction = await extract()
    const result = convertPages(extraction.paginas, contextoDeExemplo())

    expect(extraction.totalPages).toBe(6)
    expect(result.lessons.length).toBeGreaterThan(40)

    // 6 páginas: 2 capas ignoradas, 1 curso não cadastrado, 1 grade vazia, o resto com aula.
    expect(result.ignored.map((i) => i.pagina)).toEqual([1, 3])
    // Toda turma do PDF chega à conferência — inclusive as que não viraram nenhuma aula.
    // Grade vazia de verdade: anunciada, sem nenhuma aula lida.
    const withoutLesson = result.classes.filter((t) => t.lessons.length === 0)
    expect(withoutLesson.map((t) => t.codigo)).toEqual(["LICENCIATURA EM QUÍMICA - 2º Período"])
    // Curso faltando não é mais "sem aula": a grade é lida, e é isso que diz se vale cadastrar. A
    // única sem aula é a grade vazia da Licenciatura em Química, que é outro curso que a Química
    // técnica do cadastro: o nível que o título escreve por palavra separa os dois.
    const withoutCourse = result.classes.filter((t) => t.courseAcronym === null)
    expect(withoutCourse.length).toBeGreaterThan(0)
    expect(withoutCourse.filter((t) => t.lessons.length === 0).map((t) => t.codigo)).toEqual(["LICENCIATURA EM QUÍMICA - 2º Período"])
    // Os problemas de página são os dois tipos conhecidos: curso fora do cadastro e grade vazia.
    expect(result.problems.every((p) => /não cadastrado|Grade vazia/.test(p.reason))).toBe(true)
    expect(result.problems.filter((p) => /não cadastrado/.test(p.reason)).map((p) => p.pagina)).toEqual([5, 6])

    // Toda aula que sai tem disciplina, docente e slot — nada de linha meia.
    for (const converted of result.lessons) {
      expect(converted.lesson.disciplina.length).toBeGreaterThan(0)
      expect(converted.lesson.docente.length).toBeGreaterThan(0)
      expect(converted.lesson.faixa).toBeGreaterThanOrEqual(1)
      expect(["ok", "revisar"]).toContain(converted.status)
    }
  }, 60_000)

  it("mantem os dois turnos da pagina que os tem, como turmas distintas", async () => {
    const extraction = await extract()
    const result = convertPages(extraction.paginas, contextoDeExemplo())
    const ofClass = result.lessons.filter((a) => a.lesson.codigo === "211C")
    expect(new Set(ofClass.map((a) => a.lesson.turno))).toEqual(new Set(["Manhã", "Tarde"]))
  }, 60_000)

  it("RF021: grava laboratorio no local e faz uma aula por grupo da turma dividida", async () => {
    const extraction = await extract()
    const result = convertPages(extraction.paginas, contextoDeExemplo())
    // o documento divide a célula em dois grupos: cada um vira uma aula, com o seu docente e laboratório
    const inLab = result.lessons.filter(
      (a) => a.lesson.local.startsWith("LAB.") && a.lesson.dia === "Segunda" && a.lesson.faixa === 1,
    )
    expect(inLab.map((a) => [a.lesson.disciplina, a.lesson.docente, a.lesson.local, a.status])).toEqual([
      ["DESENHO ARQUITETÔNICO I", "SDENISON DE ARAUJO", "LAB. DESENHO 1", "ok"],
      ["DESENHO ARQUITETÔNICO I", "MARIA REGINA GONÇALVES", "LAB. DESENHO 2", "ok"],
    ])
    expect(inLab.every((a) => a.note.includes("turma dividida em laboratórios"))).toBe(true)

    const outside = result.lessons.find((a) => a.lesson.disciplina === "ESTUDO DAS ARTES")
    expect(outside?.lesson.local).toBe("fora")
  }, 60_000)

  it("nenhuma aula se repete: o que a conferencia mostra e o que a store guarda", async () => {
    const extraction = await extract()
    const result = convertPages(extraction.paginas, contextoDeExemplo())
    // cada aula tem o seu id, inclusive os grupos da turma dividida no mesmo slot (RF021)
    const ids = result.lessons.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)

    // o slot só se repete na turma dividida em laboratórios, e cada grupo num laboratório diferente
    const bySlot = Map.groupBy(result.lessons, (a) => `${a.lesson.codigo}|${a.lesson.turno}|${a.lesson.dia}|${a.lesson.faixa}`)
    for (const lessons of bySlot.values()) {
      if (lessons.length === 1) continue
      expect(lessons.every((a) => a.note.includes("turma dividida em laboratórios"))).toBe(true)
      expect(new Set(lessons.map((a) => a.lesson.local)).size).toBe(lessons.length)
    }
  }, 60_000)

  it("so converte as paginas pedidas", async () => {
    const extraction = await extract("2")
    expect(extraction.paginas.map((p) => p.pagina)).toEqual([2])
    expect(extraction.totalPages).toBe(6)
    expect(convertPages(extraction.paginas, contextoDeExemplo()).lessons.length).toBeGreaterThan(0)
  }, 60_000)
})
