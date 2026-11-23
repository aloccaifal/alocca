import { beforeEach, describe, expect, it } from "vitest"

import { turmas } from "../classes/classes-data"

import {
  alterarCurso,
  alterarSala,
  alternarCurso,
  alternarItemVistoria,
  alternarSituacaoSala,
  criarBloco,
  criarCurso,
  criarItemVistoria,
  criarSala,
  cursosAtuais,
  desfazerCursos,
  encerrarIndisponibilidade,
  excluirBloco,
  historicoDe,
  registrarIndisponibilidade,
  renomearItemVistoria,
  resetarCadastro,
  restaurarCursosDoBanco,
  salasAtuais,
  salvarFaixas,
} from "./registry-store"

beforeEach(resetarCadastro)

describe("salas no cadastro", () => {
  it("monta o código a partir de bloco, andar e número", () => {
    const r = criarSala({ bloco: "BPRI", andar: "2", numero: "9", tipo: "Sala convencional" })
    expect(r.ok).toBe(true)
    const nova = salasAtuais().find((s) => s.codigo === "BPRI-2-09")
    expect(nova?.andar).toBe("2º andar")
    // A capacidade vem da vistoria, nunca do cadastro.
    expect(nova?.cadeiras).toBeNull()
    expect(nova?.vistoria).toBeNull()
  })

  it("recusa a sala que já existe e o bloco não cadastrado", () => {
    expect(
      criarSala({ bloco: "BPRI", andar: "1", numero: "11", tipo: "Sala convencional" }).ok,
    ).toBe(false)
    expect(
      criarSala({ bloco: "BMEC", andar: "1", numero: "01", tipo: "Sala convencional" }).ok,
    ).toBe(false)
  })

  it("não muda o tipo de quem é sala de referência de uma turma", () => {
    const r = alterarSala("BPRI-1-24", { tipo: "Laboratório", lab: "" }, turmas)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.motivo).toContain("sala de referência")
  })

  it("grava o nome do laboratório quando a sala não é de ninguém", () => {
    expect(alterarSala("BINF-1-07", { tipo: "Laboratório", lab: "LAB 1-07 (30)" }, turmas).ok).toBe(true)
    expect(salasAtuais().find((s) => s.codigo === "BINF-1-07")?.lab).toBe("LAB 1-07 (30)")
  })

  it("desativar a sala que é de uma turma é recusado; a livre é desativada", () => {
    expect(alternarSituacaoSala("BPRI-1-04", turmas).ok).toBe(false)
    expect(alternarSituacaoSala("BPRI-1-11", turmas).ok).toBe(true)
    expect(salasAtuais().find((s) => s.codigo === "BPRI-1-11")?.situacao).toBe("Desativada")
  })

  it("registra e encerra a indisponibilidade, com datas e motivo conferidos", () => {
    expect(registrarIndisponibilidade("BELE-T-04", { de: "2026-05-04", ate: "2026-04-20", motivo: "Obra" }).ok).toBe(false)
    expect(registrarIndisponibilidade("BELE-T-04", { de: "2026-05-04", ate: "2026-05-15", motivo: "  " }).ok).toBe(false)
    expect(
      registrarIndisponibilidade("BELE-T-04", { de: "2026-05-04", ate: "2026-05-15", motivo: "Troca do piso" }).ok,
    ).toBe(true)
    expect(salasAtuais().find((s) => s.codigo === "BELE-T-04")?.indisponivel?.motivo).toBe("Troca do piso")
    expect(encerrarIndisponibilidade("BELE-T-04").ok).toBe(true)
    expect(salasAtuais().find((s) => s.codigo === "BELE-T-04")?.indisponivel).toBeNull()
  })
})

describe("blocos e cursos", () => {
  it("só aceita sigla de 2 a 6 letras e nome novo", () => {
    expect(criarBloco({ sigla: "B", nome: "Bloco de Cultura" }).ok).toBe(false)
    expect(criarBloco({ sigla: "BPRI", nome: "Bloco de Cultura" }).ok).toBe(false)
    expect(criarBloco({ sigla: "BCUL", nome: "Bloco Principal" }).ok).toBe(false)
    expect(criarBloco({ sigla: "BCUL", nome: "Bloco de Cultura" }).ok).toBe(true)
  })

  it("bloco com sala não sai do cadastro; bloco vazio sai e libera os cursos", () => {
    expect(excluirBloco("BINF").ok).toBe(false)
    criarBloco({ sigla: "BCUL", nome: "Bloco de Cultura" })
    expect(excluirBloco("BCUL").ok).toBe(true)
    expect(salasAtuais().length).toBeGreaterThan(0)
  })

  it("curso com turma no semestre não é desativado; o recém-cadastro sai de circulação", () => {
    expect(alternarCurso("DS", turmas).ok).toBe(false)
    criarCurso({ sigla: "ADM", nome: "Administração", nivel: "Subsequente", bloco: "BPRI" })
    expect(alternarCurso("ADM", turmas).ok).toBe(true)
  })

  it("não deixa dois cursos com o mesmo nome", () => {
    expect(criarCurso({ sigla: "DS2", nome: "Química", nivel: "Superior", bloco: "" }).ok).toBe(false)
    expect(alterarCurso("LET", { nome: "Química", nivel: "Superior", bloco: "" }).ok).toBe(false)
  })
})

describe("catálogo de vistoria", () => {
  it("renomear leva o que já foi registrado na sala para o nome novo", () => {
    const antes = salasAtuais().find((s) => s.codigo === "BPRI-1-07")
    expect(antes?.itens["Ar-condicionado"]).toBe(false)
    expect(renomearItemVistoria("Ar-condicionado", "Ar-condicionado split").ok).toBe(true)
    const depois = salasAtuais().find((s) => s.codigo === "BPRI-1-07")
    expect(depois?.itens["Ar-condicionado split"]).toBe(false)
    expect(depois?.itens["Ar-condicionado"]).toBeUndefined()
  })

  it("item fora do formulário continua contado nas salas que o têm", () => {
    criarItemVistoria("Caixa de som")
    expect(alternarItemVistoria("Caixa de som").ok).toBe(true)
    expect(historicoDe("item:Caixa de som").map((e) => e.acao)).toContain("Saiu do formulário")
  })
})

describe("faixas de horário", () => {
  it("exige horário em ordem e guarda só para o semestre em preparação", () => {
    expect(salvarFaixas("Manhã", ["7h00", ""]).ok).toBe(false)
    expect(salvarFaixas("Manhã", ["7h00", "6h50"]).ok).toBe(false)
    // 9h50 antes de 10h40: comparados como texto, estariam na ordem errada.
    expect(salvarFaixas("Manhã", ["10h40", "9h50"]).ok).toBe(false)
    expect(salvarFaixas("Manhã", ["7h00", "9h50", "10h40"]).ok).toBe(true)
    expect(historicoDe("faixas:Manhã").at(-1)?.detalhe).toContain("10h40")
  })
})

describe("cursos vindos do banco", () => {
  it("um curso que aparece em várias turmas entra uma vez só", () => {
    const alimentos = { sigla: "ALIMENTO", nome: "Alimentos", nivel: "Técnico integrado" as const, bloco: null, inativo: false }
    expect(restaurarCursosDoBanco([alimentos, alimentos, alimentos])).toBe(1)
    expect(cursosAtuais().filter((c) => c.sigla === "ALIMENTO")).toHaveLength(1)
  })
})

describe("desfazerCursos", () => {
  beforeEach(resetarCadastro)

  it("tira os cursos e o histórico deles, sem mexer nos outros", () => {
    const antes = cursosAtuais().length
    criarCurso({ sigla: "MECANICA", nome: "Mecânica", nivel: "Técnico integrado", bloco: "" })
    desfazerCursos(["MECANICA"])
    expect(cursosAtuais()).toHaveLength(antes)
    expect(historicoDe("curso:MECANICA")).toEqual([])
  })
})
