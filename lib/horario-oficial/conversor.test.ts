import { describe, expect, it } from "vitest"
import { horariosPorTurno } from "@/components/classes/detail-data"
import type { Curso } from "@/components/registry/registry-data"
import type { PaginaLida } from "./modelo"
import { converterPaginas, type ContextoConversao } from "./conversor"

const cursos: Curso[] = [
  { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado", bloco: "1", inativo: false },
  { sigla: "QUI", nome: "Química", nivel: "Técnico integrado", bloco: "2", inativo: false },
]
const contexto: ContextoConversao = {
  cursos,
  turmas: [{ codigo: "914C", curso: "Desenvolvimento de Sistemas", turno: "Manhã" }],
  faixas: {
    Manhã: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["7h00", "7h50", "8h40", "9h50", "10h40", "11h30"][p - 1] })),
    Tarde: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["13h30", "14h20", "15h10", "16h20", "17h10", "18h00"][p - 1] })),
    Noite: [1, 2, 3, 4].map((p) => ({ periodo: p, horario: ["18h50", "19h40", "20h40", "21h30"][p - 1] })),
  },
  disciplinasFora: ["Educação Física"],
}

function pagina(parte: Partial<PaginaLida> & { pagina: number; titulo: string }): PaginaLida {
  return { blocos: [], pendencias: [], ...parte }
}

const aula = (parte: Partial<PaginaLida["blocos"][number]> & { dia: string }) => ({
  faixas: [{ ordem: 1, turno: "Manhã" as const, inicio: "07:00", fim: "07:50" }],
  disciplina: "Matemática",
  docentes: ["Ana Braga"],
  laboratorio: null,
  linhasOriginais: ["Matemática", "Ana Braga"],
  revisar: false,
  bbox: [0, 0, 1, 1] as [number, number, number, number],
  ...parte,
})

describe("converterPaginas", () => {
  it("monta a aula com curso do cadastro, dia e faixa", () => {
    const r = converterPaginas(
      [pagina({ pagina: 1, titulo: "DESENVOLVIMENTO DE SISTEMAS-914C", blocos: [aula({ dia: "Segunda" })] })],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.aulas[0].aula).toEqual({
      curso: "Desenvolvimento de Sistemas",
      codigo: "914C",
      turno: "Manhã",
      dia: "Segunda",
      faixa: 1,
      disciplina: "Matemática",
      docente: "Ana Braga",
      local: "",
    })
    expect(r.aulas[0].acao).toBe("atualiza")
    expect(r.aulas[0].estado).toBe("ok")
  })

  it("turma nova entra como inclusao", () => {
    const r = converterPaginas(
      [pagina({ pagina: 1, titulo: "DESENVOLVIMENTO DE SISTEMAS-999X", blocos: [aula({ dia: "Segunda" })] })],
      contexto,
    )
    expect(r.aulas[0].acao).toBe("inclui")
  })

  it("bloco de duas faixas vira duas aulas", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [
            aula({
              dia: "Terça",
              faixas: [
                { ordem: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" },
                { ordem: 2, turno: "Manhã", inicio: "07:50", fim: "08:40" },
              ],
            }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.aulas.map((a) => a.aula.faixa)).toEqual([1, 2])
  })

  it("bloco marcado para revisao entra gravado, marcado, com o original na nota", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [aula({ dia: "Segunda", revisar: true, linhasOriginais: ["MATEMÁTICA APLICADA", "À", "ANA BRAGA"] })],
        }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.aulas[0].estado).toBe("revisar")
    expect(r.aulas[0].nota).toContain("MATEMÁTICA APLICADA")
  })

  it("docentes viram uma lista unida por barra e o laboratorio vai na nota", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [aula({ dia: "Segunda", docentes: ["Ana Braga", "Caio Dias"], laboratorio: "LAB. 1-02" })],
        }),
      ],
      contexto,
    )
    expect(r.aulas[0].aula.docente).toBe("Ana Braga / Caio Dias")
    expect(r.aulas[0].nota).toContain("LAB. 1-02")
    expect(r.aulas[0].aula.local).toBe("LAB. 1-02")
  })

  it("disciplina fora da sala fica anotada", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [aula({ dia: "Segunda", disciplina: "Educação Física" })],
        }),
      ],
      contexto,
    )
    expect(r.aulas[0].nota).toContain("fora da sala")
    expect(r.aulas[0].aula.local).toBe("fora")
  })

  it("faixa que nao existe no turno do semestre e problema e nao entra", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [aula({ dia: "Quarta", faixas: [{ ordem: 6, turno: "Noite", inicio: "21:30", fim: "22:20" }] })],
        }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(0)
    expect(r.problemas[0].motivo).toContain("Noite")
    expect(r.problemas[0].motivo).toContain("6")
  })

  it("horario do pdf diferente do configurado grava a aula marcada, nao descarta", () => {
    // O protótipo configura a 1ª da tarde em 13h30; o PDF real traz 13:00.
    // A 1ª aula é a 1ª aula: apagar a célula custuma perder hora de aula real.
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [aula({ dia: "Segunda", faixas: [{ ordem: 1, turno: "Tarde", inicio: "13:00", fim: "13:50" }] })],
        }),
      ],
      contexto,
    )
    expect(r.problemas).toHaveLength(0)
    expect(r.aulas).toHaveLength(1)
    expect(r.aulas[0].aula.faixa).toBe(1)
    // A aula entra no slot certo e não se perde; desacordo de relógio é para olhar antes de gravar.
    expect(r.aulas[0].estado).toBe("revisar")
    expect(r.aulas[0].descompasso).toEqual({ pdf: "13:00", semestre: "13:30" })
    expect(r.aulas[0].nota).toContain("13:00")
    expect(r.aulas[0].nota).toContain("13:30")
    expect(r.turmas[0].situacao).toBe("revisar")
  })

  it("curso fora do cadastro vira problema, mas a grade é lida para dizer se vale cadastrar", () => {
    const r = converterPaginas(
      [pagina({ pagina: 7, titulo: "SUBSEQUENTE EM ELETROTÉNICA-431C", blocos: [aula({ dia: "Segunda" })] })],
      contexto,
    )
    expect(r.problemas).toHaveLength(1)
    expect(r.problemas[0].pagina).toBe(7)
    expect(r.problemas[0].motivo).toMatch(/não cadastrado/)
    // A aula é lida com o nome que o PDF escreveu: sem isso, "turma sem grade" e "curso faltando"
    // ficam indistinguíveis e a tela oferece cadastro para quem não tem nada para importar.
    expect(r.turmas[0]).toMatchObject({ cursoSigla: null, situacao: "problema" })
    expect(r.turmas[0].aulas).toHaveLength(1)
    expect(r.turmas[0].aulas[0].aula.curso).toBe("ELETROTÉNICA")
  })

  it("capa de curso e ignorada com motivo, nao problema", () => {
    const r = converterPaginas([pagina({ pagina: 9, titulo: "CURSO DE QUÍMICA" })], contexto)
    expect(r.ignoradas).toEqual([{ pagina: 9, titulo: "CURSO DE QUÍMICA", motivo: "capa de curso ou seção" }])
    expect(r.problemas).toHaveLength(0)
  })

  it("grade sem aula vira turma na lista, com problema, nao uma lista aparte", () => {
    const r = converterPaginas([pagina({ pagina: 3, titulo: "QUÍMICA - 2º Período" })], contexto)
    expect(r.turmas).toHaveLength(1)
    expect(r.turmas[0]).toMatchObject({ codigo: "QUÍMICA - 2º Período", situacao: "problema", aulas: [] })
    expect(r.turmas[0].motivo).toMatch(/vazia/i)
  })

  it("mesma turma em duas paginas: a segunda e problema, nao sobrescreve", () => {
    const r = converterPaginas(
      [
        pagina({ pagina: 2, titulo: "QUÍMICA - 2º Período", blocos: [aula({ dia: "Segunda" })] }),
        pagina({ pagina: 5, titulo: "QUÍMICA - 2º Período", blocos: [aula({ dia: "Terça" })] }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.problemas[0].pagina).toBe(5)
    expect(r.problemas[0].motivo).toContain("página 2")
  })

  it("pagina que empilha manha e tarde vira uma turma por turno", () => {
    // Medido no PDF real: 43 de 163 paginas de turma trazem dois turnos na mesma pagina.
    const r = converterPaginas(
      [
        pagina({
          pagina: 4,
          titulo: "QUÍMICA - 2º Período",
          blocos: [
            aula({ dia: "Segunda", faixas: [{ ordem: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" }] }),
            aula({ dia: "Terça", faixas: [{ ordem: 1, turno: "Noite", inicio: "18:50", fim: "19:40" }] }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.problemas).toHaveLength(0)
    expect(r.aulas).toHaveLength(2)
    expect(r.aulas.map((a) => `${a.aula.turno} ${a.aula.faixa}`)).toEqual(["Manhã 1", "Noite 1"])
  })

  it("acao depende do turno: turma cadastrada so de manha nao cobre a noturna", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [
            aula({ dia: "Segunda", faixas: [{ ordem: 1, turno: "Manhã", inicio: "07:00", fim: "07:50" }] }),
            aula({ dia: "Segunda", faixas: [{ ordem: 1, turno: "Noite", inicio: "18:50", fim: "19:40" }] }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.aulas.map((a) => a.acao)).toEqual(["atualiza", "inclui"])
  })

  it("duas células no mesmo slot viram uma aula so, marcada, sem perder texto", () => {
    // Medido no documento real: a grade divide a célula em duas metades lado a lado (grupo de
    // laboratório, mesmo y, x adjacente). A modelagem do app guarda UMA aula por
    // (turma, turno, dia, faixa): duas aulas na mesma chave sobrescrevem em silêncio na store.
    const r = converterPaginas(
      [
        pagina({
          pagina: 9,
          titulo: "QUÍMICA - 711C",
          blocos: [
            aula({
              dia: "Segunda",
              disciplina: "DESENHO ARQUITETÔNICO I",
              docentes: ["SDENISON DE ARAUJO"],
              laboratorio: "LAB. DESENHO 1",
            }),
            aula({
              dia: "Segunda",
              disciplina: "DESENHO ARQUITETÔNICO I",
              docentes: ["MARIA REGINA GONÇALVES"],
              laboratorio: "LAB. DESENHO 2",
            }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.aulas[0].aula.docente).toBe("SDENISON DE ARAUJO / MARIA REGINA GONÇALVES")
    expect(r.aulas[0].estado).toBe("revisar")
    expect(r.aulas[0].nota).toContain("LAB. DESENHO 2")
    expect(r.aulas[0].nota).toMatch(/slot/)
  })

  it("disciplinas diferentes no mesmo slot se juntam, nenhuma desaparece", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 9,
          titulo: "QUÍMICA - 711C",
          blocos: [
            aula({ dia: "Terça", disciplina: "DESENHO ASSISTIDO POR COMPUTADOR", docentes: ["LOURIVAL LOPES"] }),
            aula({
              dia: "Terça",
              disciplina: "INFORMÁTICA BÁSICA",
              docentes: ["WALDINIS"],
              laboratorio: "LAB T-03",
            }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.aulas[0].aula.disciplina).toBe("DESENHO ASSISTIDO POR COMPUTADOR / INFORMÁTICA BÁSICA")
    expect(r.aulas[0].aula.docente).toBe("LOURIVAL LOPES / WALDINIS")
    expect(r.aulas[0].estado).toBe("revisar")
  })

  it("slots diferentes nao se juntam e a contagem bate com o que a store guarda", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "QUÍMICA - 711C",
          blocos: [aula({ dia: "Segunda" }), aula({ dia: "Terça" })],
        }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(2)
    const chaves = new Set(
      r.aulas.map((a) => `${a.aula.codigo}|${a.aula.turno}|${a.aula.dia}|${a.aula.faixa}`),
    )
    expect(chaves.size).toBe(r.aulas.length)
  })

  it("pagina sem titulo e problema", () => {
    const r = converterPaginas([pagina({ pagina: 1, titulo: "", blocos: [aula({ dia: "Segunda" })] })], contexto)
    expect(r.aulas).toHaveLength(0)
    expect(r.problemas[0].motivo).toMatch(/título/)
  })

  it("uma pagina ruim nao impede as boas", () => {
    const r = converterPaginas(
      [
        pagina({ pagina: 1, titulo: "CURSO DE QUÍMICA" }),
        pagina({ pagina: 2, titulo: "INSTITUTO FEDERAL DE ALAGOAS", blocos: [aula({ dia: "Segunda" })] }),
        pagina({ pagina: 3, titulo: "QUÍMICA - 2º Período", blocos: [aula({ dia: "Terça" })] }),
      ],
      contexto,
    )
    expect(r.aulas).toHaveLength(1)
    expect(r.ignoradas).toHaveLength(1)
    expect(r.problemas).toHaveLength(1)
  })

  it("usa as faixas do semestre em preparacao quando o contexto nao vem", () => {
    const r = converterPaginas([
      pagina({ pagina: 1, titulo: "QUÍMICA - 2º Período", blocos: [aula({ dia: "Segunda" })] }),
    ])
    expect(r.aulas[0].aula.faixa).toBe(1)
    expect(r.aulas[0].aula.curso).toBe("Química")
    // as faixas padrão do protótipo começam em 7h00 na manhã, igual ao PDF
    expect(r.problemas).toHaveLength(0)
    expect(horariosPorTurno.Manhã[0].horario).toBe("7h00")
  })
})

describe("turmas que o conversor devolve", () => {
  it("curso não cadastrado aparece como turma, com situacao problema e sem sigla", () => {
    const r = converterPaginas(
      [pagina({ pagina: 47, titulo: "EDIFICAÇÕES-211C", blocos: [aula({ dia: "Segunda" })] })],
      contexto,
    )
    expect(r.turmas).toHaveLength(1)
    expect(r.turmas[0]).toMatchObject({
      codigo: "211C",
      cursoNoPdf: "EDIFICAÇÕES",
      cursoSigla: null,
      situacao: "problema",
      motivo: expect.stringContaining("não cadastrado"),
      pagina: 47,
    })
    expect(r.turmas[0].aulas).toHaveLength(1)
  })

  it("grade vazia aparece como turma com problema, não como lista de códigos", () => {
    const r = converterPaginas(
      [pagina({ pagina: 8, titulo: "QUÍMICA-913C", blocos: [] })],
      contexto,
    )
    expect(r.turmas).toHaveLength(1)
    expect(r.turmas[0]).toMatchObject({ situacao: "problema", codigo: "913C" })
    expect(r.turmas[0].motivo).toMatch(/vazia/i)
  })

  it("descompasso de relógio marca a aula como revisar, não ok", () => {
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "DESENVOLVIMENTO DE SISTEMAS-914C",
          blocos: [
            aula({
              dia: "Segunda",
              faixas: [{ ordem: 1, turno: "Manhã", inicio: "09:00", fim: "09:50" }],
            }),
          ],
        }),
      ],
      contexto,
    )
    expect(r.aulas[0].descompasso).not.toBeNull()
    expect(r.aulas[0].estado).toBe("revisar")
    expect(r.turmas[0].situacao).toBe("revisar")
  })

  it("aulas é exatamente a junção das aulas das turmas", () => {
    const r = converterPaginas(
      [
        pagina({ pagina: 1, titulo: "DESENVOLVIMENTO DE SISTEMAS-914C", blocos: [aula({ dia: "Segunda" })] }),
        pagina({ pagina: 2, titulo: "QUÍMICA-915C", blocos: [aula({ dia: "Terça" })] }),
      ],
      contexto,
    )
    expect(r.aulas).toEqual(r.turmas.flatMap((t) => t.aulas))
    expect(r.turmas).toHaveLength(2)
  })

  it("turma limpa tem situacao ok, sigla do cadastro e nivel pelo formato do titulo", () => {
    const r = converterPaginas(
      [pagina({ pagina: 1, titulo: "DESENVOLVIMENTO DE SISTEMAS-914C", blocos: [aula({ dia: "Segunda" })] })],
      contexto,
    )
    expect(r.turmas[0]).toMatchObject({
      situacao: "ok",
      cursoSigla: "DS",
      nivel: "Técnico integrado",
      tituloVerbatim: "DESENVOLVIMENTO DE SISTEMAS-914C",
    })
  })

  it("nivel do curso vale para todas as turmas, e a palavra do titulo vence o codigo", () => {
    // A página que abre o grupo é a que não diz nada; outra página do mesmo curso diz "SUBSEQUENTE".
    const r = converterPaginas(
      [
        pagina({ pagina: 1, titulo: "MECÂNICA - 611C", blocos: [aula({ dia: "Segunda" })] }),
        pagina({ pagina: 2, titulo: "SUBSEQUENTE EM MECÂNICA-612C", blocos: [aula({ dia: "Segunda" })] }),
      ],
      contexto,
    )
    expect(r.turmas.map((t) => t.nivel)).toEqual(["Subsequente", "Subsequente"])
  })

  it("página repetida marca todos os grupos da turma, não só o primeiro criado", () => {
    // A página 1 define Manhã e Tarde; a página 2 repete o código. O aviso tem de chegar aos dois.
    const r = converterPaginas(
      [
        pagina({
          pagina: 1,
          titulo: "QUÍMICA-211C",
          blocos: [
            aula({ dia: "Segunda" }),
            aula({ dia: "Terça", faixas: [{ ordem: 1, turno: "Tarde", inicio: "13:30", fim: "14:20" }] }),
          ],
        }),
        pagina({ pagina: 2, titulo: "QUÍMICA-211C", blocos: [aula({ dia: "Quarta" })] }),
      ],
      contexto,
    )
    expect(r.turmas.map((t) => t.turno).sort()).toEqual(["Manhã", "Tarde"])
    for (const t of r.turmas) expect(t.motivo).toMatch(/página repetida/i)
  })

  it("nivel do titulo chega na turma para pre-selecionar o cadastro", () => {
    const r = converterPaginas(
      [pagina({ pagina: 3, titulo: "LICENCIATURA EM QUÍMICA-211C", blocos: [] })],
      contexto,
    )
    expect(r.turmas[0].nivel).toBe("Superior")
  })
})
