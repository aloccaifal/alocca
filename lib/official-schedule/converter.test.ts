import { describe, expect, it } from "vitest"
import { horariosPorTurno } from "@/components/classes/detail-data"
import type { Curso } from "@/components/registry/registry-data"
import type { ReadPage } from "./model"
import { convertPages, type ConversionContext } from "../official-schedule/converter"
import { contextoDeExemplo } from "./fixtures/contexto"

const courses: Curso[] = [
  { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado", bloco: "1", inativo: false },
  { sigla: "QUI", nome: "Química", nivel: "Técnico integrado", bloco: "2", inativo: false },
]
const context: ConversionContext = {
  courses: courses,
  classes: [{ codigo: "914C", curso: "Desenvolvimento de Sistemas", turno: "Manhã" }],
  timeSlots: {
    Manhã: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["7h00", "7h50", "8h40", "9h50", "10h40", "11h30"][p - 1] })),
    Tarde: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["13h30", "14h20", "15h10", "16h20", "17h10", "18h00"][p - 1] })),
    Noite: [1, 2, 3, 4].map((p) => ({ periodo: p, horario: ["18h50", "19h40", "20h40", "21h30"][p - 1] })),
  },
  subjectsOutside: ["Educação Física"],
}

function page(part: Partial<ReadPage> & { pagina: number; title: string }): ReadPage {
  return { blocks: [], pending: [], ...part }
}

const lesson = (part: Partial<ReadPage["blocks"][number]> & { dia: string }) => ({
  timeSlots: [{ order: 1, turno: "Manhã" as const, inicio: "07:00", fim: "07:50" }],
  disciplina: "Matemática",
  teachers: ["Ana Braga"],
  lab: null,
  originalRows: ["Matemática", "Ana Braga"],
  review: false,
  bbox: [0, 0, 1, 1] as [number, number, number, number],
  ...part,
})

describe("converterPaginas", () => {
  it("monta a aula com curso do cadastro, dia e faixa", () => {
    const r = convertPages(
      [page({ pagina: 1, title: "DESENVOLVIMENTO DE SISTEMAS-914C", blocks: [lesson({ dia: "Segunda" })] })],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].lesson).toEqual({
      curso: "Desenvolvimento de Sistemas",
      codigo: "914C",
      turno: "Manhã",
      dia: "Segunda",
      faixa: 1,
      disciplina: "Matemática",
      docente: "Ana Braga",
      local: "",
    })
    expect(r.lessons[0].action).toBe("atualiza")
    expect(r.lessons[0].status).toBe("ok")
  })

  it("turma nova entra como inclusao", () => {
    const r = convertPages(
      [page({ pagina: 1, title: "DESENVOLVIMENTO DE SISTEMAS-999X", blocks: [lesson({ dia: "Segunda" })] })],
      context,
    )
    expect(r.lessons[0].action).toBe("inclui")
  })

  it("bloco de duas faixas vira duas aulas", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [
            lesson({
              dia: "Terça",
              timeSlots: [
                { order: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" },
                { order: 2, turno: "Manhã", inicio: "07:50", fim: "08:40" },
              ],
            }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons.map((a) => a.lesson.faixa)).toEqual([1, 2])
  })

  it("bloco marcado para revisao entra gravado, marcado, com o original na nota", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [lesson({ dia: "Segunda", review: true, originalRows: ["MATEMÁTICA APLICADA", "À", "ANA BRAGA"] })],
        }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].status).toBe("revisar")
    expect(r.lessons[0].note).toContain("MATEMÁTICA APLICADA")
  })

  it("docentes viram uma lista unida por barra e o laboratorio vai na nota", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [lesson({ dia: "Segunda", teachers: ["Ana Braga", "Caio Dias"], lab: "LAB. 1-02" })],
        }),
      ],
      context,
    )
    expect(r.lessons[0].lesson.docente).toBe("Ana Braga / Caio Dias")
    expect(r.lessons[0].note).toContain("LAB. 1-02")
    expect(r.lessons[0].lesson.local).toBe("LAB. 1-02")
  })

  it("disciplina fora da sala fica anotada", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [lesson({ dia: "Segunda", disciplina: "Educação Física" })],
        }),
      ],
      context,
    )
    expect(r.lessons[0].note).toContain("fora da sala")
    expect(r.lessons[0].lesson.local).toBe("fora")
  })

  it("faixa que nao existe no turno do semestre e problema e nao entra", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [lesson({ dia: "Quarta", timeSlots: [{ order: 6, turno: "Noite", inicio: "21:30", fim: "22:20" }] })],
        }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(0)
    expect(r.problems[0].reason).toContain("Noite")
    expect(r.problems[0].reason).toContain("6")
  })

  it("horario do pdf diferente do configurado grava a aula marcada, nao descarta", () => {
    // O protótipo configura a 1ª da tarde em 13h30; o PDF real traz 13:00.
    // A 1ª aula é a 1ª aula: apagar a célula custuma perder hora de aula real.
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [lesson({ dia: "Segunda", timeSlots: [{ order: 1, turno: "Tarde", inicio: "13:00", fim: "13:50" }] })],
        }),
      ],
      context,
    )
    expect(r.problems).toHaveLength(0)
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].lesson.faixa).toBe(1)
    // A aula entra no slot certo e não se perde; desacordo de relógio é para olhar antes de gravar.
    expect(r.lessons[0].status).toBe("revisar")
    expect(r.lessons[0].mismatch).toEqual({ pdf: "13:00", semester: "13:30" })
    expect(r.lessons[0].note).toContain("13:00")
    expect(r.lessons[0].note).toContain("13:30")
    expect(r.classes[0].situacao).toBe("revisar")
  })

  it("curso fora do cadastro vira problema, mas a grade é lida para dizer se vale cadastrar", () => {
    const r = convertPages(
      [page({ pagina: 7, title: "SUBSEQUENTE EM ELETROTÉNICA-431C", blocks: [lesson({ dia: "Segunda" })] })],
      context,
    )
    expect(r.problems).toHaveLength(1)
    expect(r.problems[0].pagina).toBe(7)
    expect(r.problems[0].reason).toMatch(/não cadastrado/)
    // A aula é lida com o nome que o PDF escreveu: sem isso, "turma sem grade" e "curso faltando"
    // ficam indistinguíveis e a tela oferece cadastro para quem não tem nada para importar.
    expect(r.classes[0]).toMatchObject({ courseAcronym: null, situacao: "problema" })
    expect(r.classes[0].lessons).toHaveLength(1)
    // O nome leva o nível que o título escreve por palavra: é outro curso que a Eletrotécnica técnica.
    expect(r.classes[0].lessons[0].lesson.curso).toBe("SUBSEQUENTE EM ELETROTÉNICA")
    expect(r.classes[0].courseInPdf).toBe("SUBSEQUENTE EM ELETROTÉNICA")
  })

  it("capa de curso e ignorada com motivo, nao problema", () => {
    const r = convertPages([page({ pagina: 9, title: "CURSO DE QUÍMICA" })], context)
    expect(r.ignored).toEqual([{ pagina: 9, title: "CURSO DE QUÍMICA", reason: "capa de curso ou seção" }])
    expect(r.problems).toHaveLength(0)
  })

  it("grade sem aula vira turma na lista, com problema, nao uma lista aparte", () => {
    const r = convertPages([page({ pagina: 3, title: "QUÍMICA - 2º Período" })], context)
    expect(r.classes).toHaveLength(1)
    expect(r.classes[0]).toMatchObject({ codigo: "QUÍMICA - 2º Período", situacao: "problema", lessons: [] })
    expect(r.classes[0].reason).toMatch(/vazia/i)
  })

  it("mesma turma em duas paginas: a segunda e problema, nao sobrescreve", () => {
    const r = convertPages(
      [
        page({ pagina: 2, title: "QUÍMICA - 2º Período", blocks: [lesson({ dia: "Segunda" })] }),
        page({ pagina: 5, title: "QUÍMICA - 2º Período", blocks: [lesson({ dia: "Terça" })] }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.problems[0].pagina).toBe(5)
    expect(r.problems[0].reason).toContain("página 2")
  })

  it("pagina que empilha manha e tarde vira uma turma por turno", () => {
    // Medido no PDF real: 43 de 163 paginas de turma trazem dois turnos na mesma pagina.
    const r = convertPages(
      [
        page({
          pagina: 4,
          title: "QUÍMICA - 2º Período",
          blocks: [
            lesson({ dia: "Segunda", timeSlots: [{ order: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" }] }),
            lesson({ dia: "Terça", timeSlots: [{ order: 1, turno: "Noite", inicio: "18:50", fim: "19:40" }] }),
          ],
        }),
      ],
      context,
    )
    expect(r.problems).toHaveLength(0)
    expect(r.lessons).toHaveLength(2)
    expect(r.lessons.map((a) => `${a.lesson.turno} ${a.lesson.faixa}`)).toEqual(["Manhã 1", "Noite 1"])
  })

  it("acao depende do turno: turma cadastrada so de manha nao cobre a noturna", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [
            lesson({ dia: "Segunda", timeSlots: [{ order: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" }] }),
            lesson({ dia: "Segunda", timeSlots: [{ order: 1, turno: "Noite", inicio: "18:50", fim: "19:40" }] }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons.map((a) => a.action)).toEqual(["atualiza", "inclui"])
  })

  it("RF021: a mesma disciplina em dois laboratórios no mesmo slot vira duas aulas, cada uma com o seu docente e laboratório", () => {
    // Medido no documento real: a grade divide a célula em duas metades lado a lado (grupo de
    // laboratório, mesmo y, x adjacente). Cada metade é um grupo da turma, com o docente dele.
    const r = convertPages(
      [
        page({
          pagina: 9,
          title: "QUÍMICA - 711C",
          blocks: [
            lesson({
              dia: "Segunda",
              disciplina: "DESENHO ARQUITETÔNICO I",
              teachers: ["SDENISON DE ARAUJO"],
              lab: "LAB. DESENHO 1",
            }),
            lesson({
              dia: "Segunda",
              disciplina: "DESENHO ARQUITETÔNICO I",
              teachers: ["MARIA REGINA GONÇALVES"],
              lab: "LAB. DESENHO 2",
            }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons.map((a) => [a.lesson.dia, a.lesson.faixa, a.lesson.disciplina, a.lesson.docente, a.lab])).toEqual([
      ["Segunda", 1, "DESENHO ARQUITETÔNICO I", "SDENISON DE ARAUJO", "LAB. DESENHO 1"],
      ["Segunda", 1, "DESENHO ARQUITETÔNICO I", "MARIA REGINA GONÇALVES", "LAB. DESENHO 2"],
    ])
    // Reconhecida: não vai para a lista das células a conferir, e cada aula tem o seu id.
    expect(r.lessons.map((a) => [a.status, a.ambiguous])).toEqual([
      ["ok", false],
      ["ok", false],
    ])
    expect(r.lessons.every((a) => a.note.includes("turma dividida em laboratórios"))).toBe(true)
    expect(new Set(r.lessons.map((a) => a.id)).size).toBe(2)
  })

  it("RF021: a 911C dividida em LAB. 1-04 e LAB 1-03 na terça vira duas aulas na mesma faixa", () => {
    const r = convertPages(
      [
        page({
          pagina: 3,
          title: "DESENVOLVIMENTO DE SISTEMAS-911C",
          blocks: [
            lesson({ dia: "Terça", disciplina: "FÍSICA", teachers: ["ANA RIBEIRO"], lab: "LAB. 1-04 (30)" }),
            lesson({ dia: "Terça", disciplina: "FÍSICA", teachers: ["BRUNO LEAL"], lab: "LAB 1-03 (30)" }),
          ],
        }),
      ],
      context,
    )
    expect(r.classes[0].lessons.map((a) => [a.lesson.faixa, a.lesson.docente, a.lab])).toEqual([
      [1, "ANA RIBEIRO", "LAB. 1-04 (30)"],
      [1, "BRUNO LEAL", "LAB 1-03 (30)"],
    ])
  })

  it("a mesma disciplina duas vezes no slot, no mesmo laboratório, vira uma aula só, marcada, sem perder texto", () => {
    const r = convertPages(
      [
        page({
          pagina: 9,
          title: "QUÍMICA - 711C",
          blocks: [
            lesson({ dia: "Segunda", disciplina: "DESENHO ARQUITETÔNICO I", teachers: ["SDENISON DE ARAUJO"], lab: "LAB. DESENHO 1" }),
            lesson({ dia: "Segunda", disciplina: "DESENHO ARQUITETÔNICO I", teachers: ["MARIA REGINA GONÇALVES"], lab: "lab. desenho 1" }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].lesson.docente).toBe("SDENISON DE ARAUJO / MARIA REGINA GONÇALVES")
    expect(r.lessons[0].status).toBe("revisar")
    expect(r.lessons[0].ambiguous).toBe(true)
    expect(r.lessons[0].note).toMatch(/slot/)
  })

  it("disciplinas diferentes no mesmo slot se juntam, nenhuma desaparece", () => {
    const r = convertPages(
      [
        page({
          pagina: 9,
          title: "QUÍMICA - 711C",
          blocks: [
            lesson({ dia: "Terça", disciplina: "DESENHO ASSISTIDO POR COMPUTADOR", teachers: ["LOURIVAL LOPES"] }),
            lesson({
              dia: "Terça",
              disciplina: "INFORMÁTICA BÁSICA",
              teachers: ["WALDINIS"],
              lab: "LAB T-03",
            }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].lesson.disciplina).toBe("DESENHO ASSISTIDO POR COMPUTADOR / INFORMÁTICA BÁSICA")
    expect(r.lessons[0].lesson.docente).toBe("LOURIVAL LOPES / WALDINIS")
    expect(r.lessons[0].status).toBe("revisar")
    // Cada grupo guarda a disciplina, os docentes e o laboratório dele: a importação manda uma aula por disciplina.
    expect(r.lessons[0].groups).toEqual([
      { disciplina: "DESENHO ASSISTIDO POR COMPUTADOR", docente: "LOURIVAL LOPES", lab: null },
      { disciplina: "INFORMÁTICA BÁSICA", docente: "WALDINIS", lab: "LAB T-03" },
    ])
  })

  it("slots diferentes nao se juntam e a contagem bate com o que a store guarda", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "QUÍMICA - 711C",
          blocks: [lesson({ dia: "Segunda" }), lesson({ dia: "Terça" })],
        }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(2)
    const keys = new Set(
      r.lessons.map((a) => `${a.lesson.codigo}|${a.lesson.turno}|${a.lesson.dia}|${a.lesson.faixa}`),
    )
    expect(keys.size).toBe(r.lessons.length)
  })

  it("pagina sem titulo e problema", () => {
    const r = convertPages([page({ pagina: 1, title: "", blocks: [lesson({ dia: "Segunda" })] })], context)
    expect(r.lessons).toHaveLength(0)
    expect(r.problems[0].reason).toMatch(/título/)
  })

  it("uma pagina ruim nao impede as boas", () => {
    const r = convertPages(
      [
        page({ pagina: 1, title: "CURSO DE QUÍMICA" }),
        page({ pagina: 2, title: "INSTITUTO FEDERAL DE ALAGOAS", blocks: [lesson({ dia: "Segunda" })] }),
        page({ pagina: 3, title: "QUÍMICA - 2º Período", blocks: [lesson({ dia: "Terça" })] }),
      ],
      context,
    )
    expect(r.lessons).toHaveLength(1)
    expect(r.ignored).toHaveLength(1)
    expect(r.problems).toHaveLength(1)
  })

  it("usa as faixas do cadastro de exemplo", () => {
    const r = convertPages(
      [page({ pagina: 1, title: "QUÍMICA - 2º Período", blocks: [lesson({ dia: "Segunda" })] })],
      contextoDeExemplo(),
    )
    expect(r.lessons[0].lesson.faixa).toBe(1)
    expect(r.lessons[0].lesson.curso).toBe("Química")
    // as faixas padrão do protótipo começam em 7h00 na manhã, igual ao PDF
    expect(r.problems).toHaveLength(0)
    expect(horariosPorTurno.Manhã[0].horario).toBe("7h00")
  })
})

describe("turmas que o conversor devolve", () => {
  it("curso não cadastrado aparece como turma, com situacao problema e sem sigla", () => {
    const r = convertPages(
      [page({ pagina: 47, title: "EDIFICAÇÕES-211C", blocks: [lesson({ dia: "Segunda" })] })],
      context,
    )
    expect(r.classes).toHaveLength(1)
    expect(r.classes[0]).toMatchObject({
      codigo: "211C",
      courseInPdf: "EDIFICAÇÕES",
      courseAcronym: null,
      situacao: "problema",
      reason: expect.stringContaining("não cadastrado"),
      pagina: 47,
    })
    expect(r.classes[0].lessons).toHaveLength(1)
  })

  it("grade vazia aparece como turma com problema, não como lista de códigos", () => {
    const r = convertPages(
      [page({ pagina: 8, title: "QUÍMICA-913C", blocks: [] })],
      context,
    )
    expect(r.classes).toHaveLength(1)
    expect(r.classes[0]).toMatchObject({ situacao: "problema", codigo: "913C" })
    expect(r.classes[0].reason).toMatch(/vazia/i)
  })

  it("descompasso de relógio marca a aula como revisar, não ok", () => {
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocks: [
            lesson({
              dia: "Segunda",
              timeSlots: [{ order: 1, turno: "Manhã", inicio: "09:00", fim: "09:50" }],
            }),
          ],
        }),
      ],
      context,
    )
    expect(r.lessons[0].mismatch).not.toBeNull()
    expect(r.lessons[0].status).toBe("revisar")
    expect(r.classes[0].situacao).toBe("revisar")
  })

  it("aulas é exatamente a junção das aulas das turmas", () => {
    const r = convertPages(
      [
        page({ pagina: 1, title: "DESENVOLVIMENTO DE SISTEMAS-914C", blocks: [lesson({ dia: "Segunda" })] }),
        page({ pagina: 2, title: "QUÍMICA-915C", blocks: [lesson({ dia: "Terça" })] }),
      ],
      context,
    )
    expect(r.lessons).toEqual(r.classes.flatMap((t) => t.lessons))
    expect(r.classes).toHaveLength(2)
  })

  it("turma limpa tem situacao ok, sigla do cadastro e nivel pelo formato do titulo", () => {
    const r = convertPages(
      [page({ pagina: 1, title: "DESENVOLVIMENTO DE SISTEMAS-914C", blocks: [lesson({ dia: "Segunda" })] })],
      context,
    )
    expect(r.classes[0]).toMatchObject({
      situacao: "ok",
      courseAcronym: "DS",
      nivel: "Técnico integrado",
      verbatimTitle: "DESENVOLVIMENTO DE SISTEMAS-914C",
    })
  })

  it("titulos com nivel diferente por palavra sao cursos diferentes, cada um com o seu nivel", () => {
    // No PDF real, "MECÂNICA - 611C" é o técnico integrado e "SUBSEQUENTE EM MECÂNICA-631C" o
    // subsequente: cursos diferentes. Um não empresta o nível ao outro.
    const r = convertPages(
      [
        page({ pagina: 1, title: "MECÂNICA - 611C", blocks: [lesson({ dia: "Segunda" })] }),
        page({ pagina: 2, title: "SUBSEQUENTE EM MECÂNICA-631C", blocks: [lesson({ dia: "Segunda" })] }),
      ],
      context,
    )
    expect(r.classes.map((t) => [t.courseInPdf, t.nivel])).toEqual([
      ["MECÂNICA", "Técnico integrado"],
      ["SUBSEQUENTE EM MECÂNICA", "Subsequente"],
    ])
  })

  it("nivel do curso vale para a pagina do mesmo curso que nao diz nada", () => {
    const r = convertPages(
      [
        page({ pagina: 1, title: "SISTEMAS DE INFORMAÇÃO - ELETIVAS", blocks: [lesson({ dia: "Segunda" })] }),
        page({ pagina: 2, title: "SISTEMAS DE INFORMAÇÃO - 1º Período", blocks: [lesson({ dia: "Segunda" })] }),
      ],
      context,
    )
    expect(r.classes.map((t) => t.nivel)).toEqual(["Superior", "Superior"])
  })

  it("acha no cadastro o curso do mesmo nome e do nivel do titulo", () => {
    const cursos = [
      { sigla: "MEC", nome: "Mecânica", nivel: "Técnico integrado" as const, bloco: null, inativo: false },
      { sigla: "MECSUB", nome: "Subsequente em Mecânica", nivel: "Subsequente" as const, bloco: null, inativo: false },
      { sigla: "QUI", nome: "Química", nivel: "Técnico integrado" as const, bloco: null, inativo: false },
      { sigla: "LQUI", nome: "Licenciatura em Química", nivel: "Superior" as const, bloco: null, inativo: false },
      { sigla: "LMAT", nome: "Licenciatura em Matemática", nivel: "Superior" as const, bloco: null, inativo: false },
    ]
    const titulos = [
      "MECÂNICA - 611C",
      "SUBSEQUENTE EM MECÂNICA-631C",
      "QUÍMICA - 711C",
      "LICENCIATURA EM QUÍMICA - 1º Período",
      "SUBSEQUENTE EM QUÍMICA-731C",
      "MATEMÁTICA - REOFERTA",
    ]
    const r = convertPages(
      titulos.map((title, i) => page({ pagina: i + 1, title, blocks: [lesson({ dia: "Segunda" })] })),
      { ...context, courses: cursos },
    )
    // A Subsequente em Química não está no cadastro: o nível do título não deixa cair na Química técnica.
    // A reoferta não diz o nível, e só há uma Matemática no cadastro.
    expect(r.classes.map((t) => t.courseAcronym)).toEqual(["MEC", "MECSUB", "QUI", "LQUI", null, "LMAT"])
  })

  it("página repetida marca todos os grupos da turma, não só o primeiro criado", () => {
    // A página 1 define Manhã e Tarde; a página 2 repete o código. O aviso tem de chegar aos dois.
    const r = convertPages(
      [
        page({
          pagina: 1,
          title: "QUÍMICA-211C",
          blocks: [
            lesson({ dia: "Segunda" }),
            lesson({ dia: "Terça", timeSlots: [{ order: 1, turno: "Tarde", inicio: "13:30", fim: "14:20" }] }),
          ],
        }),
        page({ pagina: 2, title: "QUÍMICA-211C", blocks: [lesson({ dia: "Quarta" })] }),
      ],
      context,
    )
    expect(r.classes.map((t) => t.turno).sort()).toEqual(["Manhã", "Tarde"])
    for (const t of r.classes) expect(t.reason).toMatch(/página repetida/i)
  })

  it("nivel do titulo chega na turma para pre-selecionar o cadastro", () => {
    const r = convertPages(
      [page({ pagina: 3, title: "LICENCIATURA EM QUÍMICA-211C", blocks: [] })],
      context,
    )
    expect(r.classes[0].nivel).toBe("Superior")
  })
})
