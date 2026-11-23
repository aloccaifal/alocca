import { describe, expect, it } from "vitest"
import { parseCell } from "../official-schedule/cell"

describe("interpretarCelula", () => {
  it("duas linhas: disciplina e docente", () => {
    expect(
      parseCell(["ARTESANATO E DESIGN", "DENISE LAGES"]),
    ).toEqual({
      disciplina: "ARTESANATO E DESIGN",
      teachers: ["DENISE LAGES"],
      lab: null,
      review: false,
    })
  })

  it("nome de disciplina quebrado em tres linhas corta pelo maior vao", () => {
    const r = parseCell(
      ["COMPOSIÇÃO PLÁSTICA E PRÁTICA", "ARTESANAL", "JULIANA AGUIAR"],
      [120, 128, 140],
    )
    expect(r.disciplina).toBe("COMPOSIÇÃO PLÁSTICA E PRÁTICA ARTESANAL")
    expect(r.teachers).toEqual(["JULIANA AGUIAR"])
    // O vão de 12 contra 8 separa os dois blocos: o corte é medido, não chutado.
    expect(r.review).toBe(false)
  })

  it("espacamento uniforme nao tem fronteira: a celula fica marcada para revisar", () => {
    // Caso real medido no PDF: o laboratório aparece no meio do texto, com o mesmo pé
    // de linha em todas as linhas. Sem vão, qualquer corte seria chute.
    const r = parseCell(
      ["PROJETO DE", "INSTALAÇÕES", "LAB. CAD 1", "ELÉTRICAS PREDIAIS", "JACKSON SILVA"],
      [100, 108, 116, 124, 132],
    )
    expect(r.review).toBe(true)
  })

  it("ultima linha de laboratorio sai do docente e vira laboratorio", () => {
    // Vãos iguais: sem reconhecer o laboratório, ele entraria na lista de docentes.
    expect(
      parseCell(["INFORMÁTICA BÁSICA E APLICADA", "WALDINIS", "LAB. CAD 2"], [519, 539, 559]),
    ).toEqual({
      disciplina: "INFORMÁTICA BÁSICA E APLICADA",
      teachers: ["WALDINIS"],
      lab: "LAB. CAD 2",
      review: false,
    })
  })

  it("reconhece LABORATORIO e LAB sem depender de pontuacao", () => {
    expect(
      parseCell(["ELETRICIDADE", "CASSIO NATAN", "LABORATÓRIO DE ELETRICIDADE"], [466, 486, 506])
        .lab,
    ).toBe("LABORATÓRIO DE ELETRICIDADE")
    expect(
      parseCell(["INFORMÁTICA BÁSICA", "CHRISTIANO", "LAB T- 03"], [100, 120, 140]).lab,
    ).toBe("LAB T- 03")
  })

  it("docente separado por barra vira mais de um docente", () => {
    const r = parseCell(["PRODUÇÃO MECÂNICA I", "PAULO DOS SANTOS / HÉLIO CARDOSO"])
    expect(r.teachers).toEqual(["PAULO DOS SANTOS", "HÉLIO CARDOSO"])
  })

  it("uma linha so e a disciplina, sem docente inventado", () => {
    expect(parseCell(["EDIFICAÇÕES"])).toEqual({
      disciplina: "EDIFICAÇÕES",
      teachers: [],
      lab: null,
      review: true,
    })
  })

  it("quatro linhas com nome de professor quebrado juntam o professor", () => {
    const r = parseCell(
      ["DESENHO", "ARQUITETÔNICO I", "MARIA REGINA", "GONÇALVES", "LAB. DESENHO 2"],
      [100, 108, 130, 138, 160],
    )
    expect(r.disciplina).toBe("DESENHO ARQUITETÔNICO I")
    expect(r.teachers).toEqual(["MARIA REGINA GONÇALVES"])
    expect(r.lab).toBe("LAB. DESENHO 2")
  })

  it("celula so com laboratorio nao inventa disciplina", () => {
    expect(parseCell(["LAB. DESENHO 1"]).disciplina).toBe("LAB. DESENHO 1")
  })

  it("reunião pedagógica e coordenação não viram aula", () => {
    expect(parseCell(["REUNIÃO PEDAGÓGIA - RP", "ÁREA DA MECÂNICA"]).disciplina).toBeNull()
    expect(parseCell(["Professor Coordenador: : JULIANA AGUIAR/COORD"]).teachers).toEqual([])
  })

  it("celula vazia devolve tudo nulo", () => {
    expect(parseCell([])).toEqual({
      disciplina: null,
      teachers: [],
      lab: null,
      review: false,
    })
  })
})
