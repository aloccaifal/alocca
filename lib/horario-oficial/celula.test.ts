import { describe, expect, it } from "vitest"
import { interpretarCelula } from "./celula"

describe("interpretarCelula", () => {
  it("duas linhas: disciplina e docente", () => {
    expect(
      interpretarCelula(["ARTESANATO E DESIGN", "DENISE LAGES"]),
    ).toEqual({
      disciplina: "ARTESANATO E DESIGN",
      docentes: ["DENISE LAGES"],
      laboratorio: null,
      revisar: false,
    })
  })

  it("nome de disciplina quebrado em tres linhas corta pelo maior vao", () => {
    const r = interpretarCelula(
      ["COMPOSIÇÃO PLÁSTICA E PRÁTICA", "ARTESANAL", "JULIANA AGUIAR"],
      [120, 128, 140],
    )
    expect(r.disciplina).toBe("COMPOSIÇÃO PLÁSTICA E PRÁTICA ARTESANAL")
    expect(r.docentes).toEqual(["JULIANA AGUIAR"])
    // O vão de 12 contra 8 separa os dois blocos: o corte é medido, não chutado.
    expect(r.revisar).toBe(false)
  })

  it("espacamento uniforme nao tem fronteira: a celula fica marcada para revisar", () => {
    // Caso real medido no PDF: o laboratório aparece no meio do texto, com o mesmo pé
    // de linha em todas as linhas. Sem vão, qualquer corte seria chute.
    const r = interpretarCelula(
      ["PROJETO DE", "INSTALAÇÕES", "LAB. CAD 1", "ELÉTRICAS PREDIAIS", "JACKSON SILVA"],
      [100, 108, 116, 124, 132],
    )
    expect(r.revisar).toBe(true)
  })

  it("ultima linha de laboratorio sai do docente e vira laboratorio", () => {
    // Vãos iguais: sem reconhecer o laboratório, ele entraria na lista de docentes.
    expect(
      interpretarCelula(["INFORMÁTICA BÁSICA E APLICADA", "WALDINIS", "LAB. CAD 2"], [519, 539, 559]),
    ).toEqual({
      disciplina: "INFORMÁTICA BÁSICA E APLICADA",
      docentes: ["WALDINIS"],
      laboratorio: "LAB. CAD 2",
      revisar: false,
    })
  })

  it("reconhece LABORATORIO e LAB sem depender de pontuacao", () => {
    expect(
      interpretarCelula(["ELETRICIDADE", "CASSIO NATAN", "LABORATÓRIO DE ELETRICIDADE"], [466, 486, 506])
        .laboratorio,
    ).toBe("LABORATÓRIO DE ELETRICIDADE")
    expect(
      interpretarCelula(["INFORMÁTICA BÁSICA", "CHRISTIANO", "LAB T- 03"], [100, 120, 140]).laboratorio,
    ).toBe("LAB T- 03")
  })

  it("docente separado por barra vira mais de um docente", () => {
    const r = interpretarCelula(["PRODUÇÃO MECÂNICA I", "PAULO DOS SANTOS / HÉLIO CARDOSO"])
    expect(r.docentes).toEqual(["PAULO DOS SANTOS", "HÉLIO CARDOSO"])
  })

  it("uma linha so e a disciplina, sem docente inventado", () => {
    expect(interpretarCelula(["EDIFICAÇÕES"])).toEqual({
      disciplina: "EDIFICAÇÕES",
      docentes: [],
      laboratorio: null,
      revisar: true,
    })
  })

  it("quatro linhas com nome de professor quebrado juntam o professor", () => {
    const r = interpretarCelula(
      ["DESENHO", "ARQUITETÔNICO I", "MARIA REGINA", "GONÇALVES", "LAB. DESENHO 2"],
      [100, 108, 130, 138, 160],
    )
    expect(r.disciplina).toBe("DESENHO ARQUITETÔNICO I")
    expect(r.docentes).toEqual(["MARIA REGINA GONÇALVES"])
    expect(r.laboratorio).toBe("LAB. DESENHO 2")
  })

  it("celula so com laboratorio nao inventa disciplina", () => {
    expect(interpretarCelula(["LAB. DESENHO 1"]).disciplina).toBe("LAB. DESENHO 1")
  })

  it("reunião pedagógica e coordenação não viram aula", () => {
    expect(interpretarCelula(["REUNIÃO PEDAGÓGIA - RP", "ÁREA DA MECÂNICA"]).disciplina).toBeNull()
    expect(interpretarCelula(["Professor Coordenador: : JULIANA AGUIAR/COORD"]).docentes).toEqual([])
  })

  it("celula vazia devolve tudo nulo", () => {
    expect(interpretarCelula([])).toEqual({
      disciplina: null,
      docentes: [],
      laboratorio: null,
      revisar: false,
    })
  })
})
