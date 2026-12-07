import { describe, expect, it } from "vitest"

import { TODAS } from "../shared/filter-neutral"
import { turmaDaLista, turmasDeExemplo, turnoDe } from "./fixture-turmas"
import {
  codigoDaTurma,
  combinaComBusca,
  emOrdem,
  filtrarTurmas,
  type FiltroTurmas,
  proximaOrdem,
  rotuloTotalTurmas,
  situacaoDaBusca,
} from "./logic"

const semFiltro: FiltroTurmas = {
  termo: "",
  curso: TODAS,
  turno: TODAS,
  situacao: TODAS,
}

const turmas = turmasDeExemplo()
const codigos = (lista: typeof turmas) => lista.map((t) => codigoDaTurma(t.nome))

describe("codigoDaTurma", () => {
  it("tira o turno do fim do nome", () => {
    expect(codigoDaTurma("211C Manhã")).toBe("211C")
    expect(codigoDaTurma("1º P de Gestão de Turismo Noite")).toBe("1º P de Gestão de Turismo")
    expect(codigoDaTurma("721C Tarde")).toBe("721C")
  })

  it("deixa o nome que não termina em turno", () => {
    expect(codigoDaTurma("914C")).toBe("914C")
  })
})

describe("combinaComBusca", () => {
  it("acha pelo código, sem diferenciar maiúsculas", () => {
    expect(codigos(turmas.filter((t) => combinaComBusca(t, "911c")))).toEqual(["911C"])
  })

  it("acha pelo curso, sem acento", () => {
    expect(turmas.filter((t) => combinaComBusca(t, "quimica"))).toHaveLength(9)
  })

  it("acha pela sala de referência", () => {
    expect(codigos(turmas.filter((t) => combinaComBusca(t, "bpri-1-04")))).toEqual(["211C"])
  })

  it("texto em branco não busca", () => {
    expect(turmas.every((t) => combinaComBusca(t, "   "))).toBe(true)
  })
})

describe("filtrarTurmas", () => {
  it("sem filtro mantém tudo", () => {
    expect(filtrarTurmas(turmas, semFiltro)).toHaveLength(turmas.length)
  })

  it("filtra pelo curso", () => {
    const filtradas = filtrarTurmas(turmas, { ...semFiltro, curso: "Química" })
    expect(filtradas).toHaveLength(9)
    expect(filtradas.every((t) => t.curso.nome === "Química")).toBe(true)
  })

  it("filtra pelo turno", () => {
    const filtradas = filtrarTurmas(turmas, { ...semFiltro, turno: "Noite" })
    expect(codigos(filtradas)).toEqual(["1º P de Gestão de Turismo"])
  })

  it("filtra pela situação do contrato", () => {
    expect(codigos(filtrarTurmas(turmas, { ...semFiltro, situacao: "sem_sala" }))).toEqual([
      "911C",
      "1º P de Gestão de Turismo",
    ])
  })

  it("combina a busca com os outros filtros", () => {
    const filtradas = filtrarTurmas(turmas, {
      termo: "química",
      curso: TODAS,
      turno: "Tarde",
      situacao: "alocada",
    })
    expect(filtradas).toHaveLength(9)
    expect(filtrarTurmas(turmas, { termo: "química", curso: TODAS, turno: "Manhã", situacao: TODAS })).toEqual([])
  })
})

describe("emOrdem", () => {
  it("sem ordem devolve a mesma lista", () => {
    expect(emOrdem(turmas, null)).toBe(turmas)
  })

  it("ordena a quantidade em número e deixa a desconhecida por último", () => {
    const asc = emOrdem(turmas, { coluna: "alunos", direcao: "asc" })
    expect(asc[0].quantidadeConsiderada).toBe(20)
    expect(asc[asc.length - 1].quantidadeConsiderada).toBeNull()
    const desc = emOrdem(turmas, { coluna: "alunos", direcao: "desc" })
    expect(desc[0].quantidadeConsiderada).toBe(45)
    expect(desc[desc.length - 1].quantidadeConsiderada).toBeNull()
  })

  it("ordena os turnos pelo dia letivo, não pelo alfabeto", () => {
    const asc = emOrdem(turmas, { coluna: "turno", direcao: "asc" })
    expect(asc[0].turno.nome).toBe("Manhã")
    expect(asc[asc.length - 1].turno.nome).toBe("Noite")
  })

  it("põe as sem sala primeiro na situação", () => {
    const asc = emOrdem(turmas, { coluna: "situacao", direcao: "asc" })
    expect(asc[0].situacao).toBe("sem_sala")
  })

  it("ordena o código em pt-BR e as cadeiras pela capacidade da sala", () => {
    expect(codigos(emOrdem(turmas, { coluna: "codigo", direcao: "asc" }).slice(0, 2))).toEqual([
      "1º P de Gestão de Turismo",
      "211C",
    ])
    const cadeiras = emOrdem(turmas, { coluna: "cadeiras", direcao: "desc" })
    expect(cadeiras[0].salaReferencia?.capacidade).toBe(40)
    expect(cadeiras[cadeiras.length - 1].salaReferencia).toBeNull()
  })

  it("turno que não está na ordem do dia vai para o fim", () => {
    const extra = turmaDaLista({ id: 99, nome: "X Integral", turno: { id: 9, nome: "Integral" } })
    const asc = emOrdem([extra, turmaDaLista({ id: 98, nome: "Y Noite", turno: turnoDe("Noite") })], { coluna: "turno", direcao: "asc" })
    expect(asc[1].turno.nome).toBe("Integral")
  })
})

describe("proximaOrdem", () => {
  it("cicla crescente, decrescente e volta à ordem natural", () => {
    const um = proximaOrdem(null, "curso")
    const dois = proximaOrdem(um, "curso")
    expect(um).toEqual({ coluna: "curso", direcao: "asc" })
    expect(dois).toEqual({ coluna: "curso", direcao: "desc" })
    expect(proximaOrdem(dois, "curso")).toBeNull()
  })

  it("recomeça ao trocar de coluna", () => {
    expect(proximaOrdem({ coluna: "alunos", direcao: "desc" }, "sala")).toEqual({ coluna: "sala", direcao: "asc" })
  })
})

describe("rotuloTotalTurmas", () => {
  it("concorda em português", () => {
    expect(rotuloTotalTurmas(1)).toBe("1 turma")
    expect(rotuloTotalTurmas(21)).toBe("21 turmas")
    expect(rotuloTotalTurmas(0)).toBe("0 turmas")
  })
})

describe("situacaoDaBusca (RF059)", () => {
  it("aceita da URL só as situações do filtro; o resto abre a lista sem filtro", () => {
    expect(situacaoDaBusca("sobra_de_cadeiras")).toBe("sobra_de_cadeiras")
    expect(situacaoDaBusca("com_sala")).toBe("com_sala")
    expect(situacaoDaBusca("qualquer")).toBeUndefined()
    expect(situacaoDaBusca(["com_sala", "sem_sala"])).toBeUndefined()
    expect(situacaoDaBusca(undefined)).toBeUndefined()
  })

  it("com sala de referência deixa de fora só as sem sala", () => {
    const turmas = turmasDeExemplo()
    const comSala = filtrarTurmas(turmas, { ...semFiltro, situacao: "com_sala" })
    expect(comSala).toEqual(turmas.filter((t) => t.situacao !== "sem_sala"))
  })
})
