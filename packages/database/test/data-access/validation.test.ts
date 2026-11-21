/** Fase 4: os esquemas Zod que saem do schema do Drizzle, com as regras e as mensagens em português. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { comAutor } from "../../src/transaction"
import { sala } from "../../src/schema"
import { validacao } from "../../src/validation"
import type { Banco } from "../support"
import { bancoComDadosDeExemplo } from "../rules/example"

/** As mensagens de erro de cada campo. */
function mensagens(resultado: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return Object.fromEntries((resultado.error?.issues ?? []).map((i) => [i.path.join("."), i.message]))
}

describe("campos e tipos vêm do schema", () => {
  it("a inclusão não tem as colunas que o banco gera", () => {
    const campos = Object.keys(validacao.vistoria.inclusao.shape)
    expect(campos).not.toContain("id")
    expect(campos).not.toContain("cadeirasEmCondicoes")
  })

  it("o enum aceita só os valores do glossário, com mensagem em português", () => {
    const resultado = validacao.reserva.inclusao.shape.finalidade.safeParse("reuniao")
    expect(resultado.success).toBe(false)
    expect(resultado.error?.issues[0].message).toMatch(/^Opção inválida/)
  })

  it("a alteração aceita só parte dos campos", () => {
    expect(validacao.sala.alteracao.safeParse({ andar: 2 }).success).toBe(true)
  })

  it("cada formulário escolhe os campos com pick", () => {
    const formulario = validacao.bloco.inclusao.pick({ sigla: true, nome: true })
    expect(formulario.parse({ sigla: "bp", nome: "Bloco Principal" })).toEqual({ sigla: "BP", nome: "Bloco Principal" })
  })
})

describe("regras de campo", () => {
  it("semestre: código ano.número e datas aaaa-mm-dd", () => {
    expect(mensagens(validacao.semestre.inclusao.safeParse({ codigo: "2026.3", inicio: "09/02/2026", fim: "2026-07-10" }))).toEqual({
      codigo: "Use o formato ano.número, como 2026.1.",
      inicio: "Use uma data no formato aaaa-mm-dd.",
    })
  })

  it("sala: o código vai para maiúsculas, sem espaços nas pontas (RN06)", () => {
    const dados = validacao.sala.inclusao.parse({ blocoId: 1, codigo: "  bpri-1-05 ", andar: 1 })
    expect(dados.codigo).toBe("BPRI-1-05")
  })

  it("nome em branco é recusado", () => {
    expect(mensagens(validacao.docente.inclusao.safeParse({ nome: "   " }))).toEqual({ nome: "Informe o nome." })
  })

  it("quantidades: não negativas, e maiores que zero onde o banco pede", () => {
    expect(mensagens(validacao.turma.alteracao.safeParse({ estimativaAlunos: -1 }))).toEqual({
      estimativaAlunos: "A estimativa de alunos não pode ser negativo.",
    })
    expect(mensagens(validacao.reserva.alteracao.safeParse({ participantesPrevistos: 0 }))).toEqual({
      participantesPrevistos: "O número de participantes previstos precisa ser maior que zero.",
    })
  })

  it("faixa de horário: ordem de 1 a 8 e hora hh:mm", () => {
    expect(mensagens(validacao.faixaHorario.alteracao.safeParse({ ordem: 9, inicio: "7h" }))).toEqual({
      ordem: "A faixa de horário vai da 1ª à 8ª.",
      inicio: "Use uma hora no formato hh:mm.",
    })
  })

  it("configuração: sobra de cadeiras entre 10% e 90% (RN26)", () => {
    expect(validacao.configuracao.alteracao.safeParse({ limiteSobraCadeiras: 0.95 }).success).toBe(false)
    expect(validacao.configuracao.alteracao.safeParse({ limiteSobraCadeiras: 0.5 }).success).toBe(true)
  })

  it("usuário: e-mail válido", () => {
    expect(mensagens(validacao.usuario.alteracao.safeParse({ email: "paulo.lima" }))).toEqual({
      email: "Informe um e-mail válido.",
    })
  })
})

describe("o que a validação aceita, o banco grava", () => {
  let banco: Banco

  beforeAll(async () => {
    banco = await bancoComDadosDeExemplo()
  })

  afterAll(async () => {
    await banco.cliente.close()
  })

  it("uma sala digitada em minúsculas entra no banco, que exige maiúsculas", async () => {
    const dados = validacao.sala.inclusao.parse({ blocoId: 1, codigo: "bpri-2-01", andar: 2, tipo: "laboratorio" })
    const [gravada] = await comAutor(banco.db, 1, (tx) => tx.insert(sala).values(dados).returning())
    expect(gravada).toMatchObject({ codigo: "BPRI-2-01", tipo: "laboratorio", situacao: "ativa" })
  })
})
