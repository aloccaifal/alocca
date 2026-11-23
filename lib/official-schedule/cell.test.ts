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

// Células medidas no PDF real (HORÁRIO_2026.1_2026.2_CURSOS.pdf), com a altura de cada linha.
describe("parseCell: casos do PDF real", () => {
  it("laboratório LaBIM não vira docente nem empurra o docente para a disciplina", () => {
    const r = parseCell(
      ["DESENHO DO", "PROJETO DE", "RODOVIAS", "ROMILDO JOSÉ", "LaBIM I"],
      [174.15, 182.31, 190.47, 206.19, 238.11],
    )
    expect(r).toMatchObject({ disciplina: "DESENHO DO PROJETO DE RODOVIAS", teachers: ["ROMILDO JOSÉ"], lab: "LaBIM I" })
  })

  it("laboratório em várias linhas no fim da célula sai inteiro", () => {
    const r = parseCell(
      ["ELETRICIDADE", "RITA DE CASSIA", "LABORATÓRIO DE", "ELETRICIDADE"],
      [280.71, 312.63, 336.39, 344.55],
    )
    expect(r).toMatchObject({ disciplina: "ELETRICIDADE", teachers: ["RITA DE CASSIA"], lab: "LABORATÓRIO DE ELETRICIDADE" })
  })

  it("disciplina que começa com LABORATÓRIO DE não é tomada por laboratório", () => {
    const r = parseCell(
      ["LABORATÓRIO DE", "CIRCUITOS ELÉTRICOS", "JOAO HENRIQUE", "Lab de Eletrônica", "Analógia e Circuitos", "Elétricos"],
      [279.42, 287.46, 299.36, 303.03, 311.19, 319.35],
    )
    expect(r).toMatchObject({
      disciplina: "LABORATÓRIO DE CIRCUITOS ELÉTRICOS",
      teachers: ["JOAO HENRIQUE"],
      lab: "Lab de Eletrônica Analógia e Circuitos Elétricos",
    })
  })

  it("três linhas de disciplina com vão igual: o docente é a linha de vão diferente", () => {
    const r = parseCell(["LABORATÓRIO DE", "ELETRÔNICA", "ANALÓGICA", "DANIEL FERREIRA"], [172.86, 180.9, 188.94, 192.8])
    expect(r).toMatchObject({ disciplina: "LABORATÓRIO DE ELETRÔNICA ANALÓGICA", teachers: ["DANIEL FERREIRA"] })
    const i = parseCell(["INSTRUMENTAÇÃO E", "AUTOMAÇÃO", "ELETRÔNICA", "ALBERTO JORGE"], [332.7, 340.74, 348.78, 352.64])
    expect(i).toMatchObject({ disciplina: "INSTRUMENTAÇÃO E AUTOMAÇÃO ELETRÔNICA", teachers: ["ALBERTO JORGE"] })
  })

  it("docente de nome em duas linhas continua inteiro", () => {
    const r = parseCell(
      ["ELETRÔNICA BÁSICA E", "INDUSTRIAL", "ROMULO AFONSO LUNA V DE", "OMENA", "LABORATÓRIO DE", "ELETRICIDADE"],
      [93.06, 101.1, 110.12, 115.76, 124.71, 132.87],
    )
    expect(r).toMatchObject({
      disciplina: "ELETRÔNICA BÁSICA E INDUSTRIAL",
      teachers: ["ROMULO AFONSO LUNA V DE OMENA"],
      lab: "LABORATÓRIO DE ELETRICIDADE",
    })
  })

  it("disciplina terminada em DE continua na linha que está na mesma altura do docente", () => {
    const r = parseCell(["SABERES E PRÁTICAS DO ENSINO DE", "LUIZ GALDINO", "MATEMÁTICA II"], [491.07, 499.11, 499.23])
    expect(r).toMatchObject({ disciplina: "SABERES E PRÁTICAS DO ENSINO DE MATEMÁTICA II", teachers: ["LUIZ GALDINO"] })
  })
})

describe("parseCell: limites das regras novas", () => {
  it("LABORATÓRIO depois de linha terminada em DE é a disciplina continuando", () => {
    const r = parseCell(["EXPERIÊNCIAS", "BÁSICAS DE", "LABORATÓRIO", "MARIA DE FATIMA"], [100, 108.04, 116.08, 119.93])
    expect(r).toMatchObject({ disciplina: "EXPERIÊNCIAS BÁSICAS DE LABORATÓRIO", teachers: ["MARIA DE FATIMA"], lab: null })
  })

  it("célula entrelaçada, com dois laboratórios no texto, continua marcada para conferir", () => {
    const r = parseCell(
      ["PROJETO DE", "INSTALAÇÕES", "LABORATÓRIO DE", "ELÉTRICAS PREDIAIS", "JACKSIEL JOSE", "INSTALAÇÕES", "ELÉTRICAS,LAB. CAD", "1"],
      [146.22, 154.26, 161.67, 162.3, 166.16, 169.83, 177.99, 186.15],
    )
    expect(r.review).toBe(true)
  })

  it("sem docente sobrando, a célula fica para conferir", () => {
    expect(parseCell(["PROJETO DE", "INSTALAÇÕES"]).review).toBe(true)
  })
})

it("disciplina chamada LABORATÓRIO DE… bem separada não fica para conferir", () => {
  const r = parseCell(["LABORATÓRIO DE", "ELETRÔNICA DIGITAL", "ROMULO PIRES", "LAB DE ELETRONICA", "DIGITAL"], [332.7, 340.74, 352.64, 364.35, 372.51])
  expect(r).toMatchObject({ disciplina: "LABORATÓRIO DE ELETRÔNICA DIGITAL", teachers: ["ROMULO PIRES"], review: false })
})

it("LAB seguido de palavra é laboratório por extenso; LAB com código não", () => {
  const r = parseCell(
    ["DESENHO TÉCNICO E", "SIMULAÇÃO", "ELETRÔNICA", "GREGOR GAMA", "LAB MULTIDISCIPLINA", "R - ELETRONICA"],
    [100, 108.04, 116.08, 119.93, 131.64, 139.8],
  )
  expect(r).toMatchObject({ disciplina: "DESENHO TÉCNICO E SIMULAÇÃO ELETRÔNICA", teachers: ["GREGOR GAMA"], lab: "LAB MULTIDISCIPLINA R - ELETRONICA" })
})
