import type { disponibilidade } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { decisoesDaPrevia, faixaIdsDe, podeGravar, quandoDoFormulario, retiradasEOutrasSalas, rotuloDasFaixasResumidas, salasMenoresQueOsParticipantes } from "./booking-form-logic"

const previa = (datas: disponibilidade.DataDaPrevia[], extra: Partial<disponibilidade.PreviaDaReserva> = {}): disponibilidade.PreviaDaReserva => ({
  sala: {} as disponibilidade.SalaDaAgenda,
  faixas: [],
  datas,
  livres: datas.filter((d) => d.livre).length,
  capacidade: { participantes: 20, capacidade: 40, situacao: "cabe" },
  precisaConfirmar: false,
  avisos: [],
  ...extra,
})
const livre = (data: string): disponibilidade.DataDaPrevia => ({ data, livre: true, conflitos: [], diaSemAula: null, outrasSalas: [] })
const comUso = (data: string, salas: number[] = []): disponibilidade.DataDaPrevia => ({ data, livre: false, conflitos: [], diaSemAula: null, outrasSalas: salas.map((id) => ({ id, codigo: `S${id}`, capacidade: 30 })) })

describe("quandoDoFormulario", () => {
  it("monta as três formas de data", () => {
    expect(quandoDoFormulario({ modo: "uma_data", data: "2026-04-15", ate: "", avulsas: [] })).toEqual({ repeticao: "uma_data", data: "2026-04-15" })
    expect(quandoDoFormulario({ modo: "toda_semana", data: "2026-04-15", ate: "2026-05-13", avulsas: [] })).toEqual({ repeticao: "toda_semana", de: "2026-04-15", ate: "2026-05-13" })
    expect(quandoDoFormulario({ modo: "datas_avulsas", data: "2026-04-15", ate: "", avulsas: ["2026-04-22", "2026-04-15"] })).toEqual({ repeticao: "datas_avulsas", datas: ["2026-04-15", "2026-04-22"] })
  })

  it("incompleto vira null, sem chamar o serviço", () => {
    expect(quandoDoFormulario({ modo: "uma_data", data: "", ate: "", avulsas: [] })).toBeNull()
    expect(quandoDoFormulario({ modo: "toda_semana", data: "2026-04-15", ate: "2026-04-01", avulsas: [] })).toBeNull()
    expect(quandoDoFormulario({ modo: "datas_avulsas", data: "2026-04-15", ate: "", avulsas: [] })).toBeNull()
  })
})

describe("faixaIdsDe", () => {
  it("traduz a ordem das faixas marcadas para os ids do turno", () => {
    const turno = { faixas: [{ id: 11, ordem: 1 }, { id: 12, ordem: 2 }, { id: 13, ordem: 3 }] }
    expect(faixaIdsDe(turno, [3, 1, 9])).toEqual([11, 13])
    expect(faixaIdsDe(undefined, [1])).toEqual([])
  })
})

describe("decisões nas datas com uso", () => {
  it("retirar é o padrão, e a escolha de outra sala vale só se a prévia a oferece", () => {
    const p = previa([livre("2026-04-15"), comUso("2026-04-22", [7]), comUso("2026-04-29", [7])])
    expect(decisoesDaPrevia(p, { "2026-04-22": 7, "2026-04-29": 9, "2026-04-15": 7 })).toEqual({ "2026-04-22": 7, "2026-04-29": "retirar" })
    expect(decisoesDaPrevia(null, { "2026-04-22": 7 })).toEqual({})
  })

  it("separa o que sai do que vai para outra sala", () => {
    expect(retiradasEOutrasSalas({ "2026-04-29": "retirar", "2026-04-22": 7 })).toEqual({ retirar: ["2026-04-29"], outraSala: [{ data: "2026-04-22", salaId: 7 }] })
  })
})

describe("podeGravar", () => {
  it("sem prévia, não", () => {
    expect(podeGravar({ previa: null, decisoes: {}, confirmouCapacidade: false, apenasLivres: false })).toBe(false)
  })

  it("com data livre, sim; sem nenhuma data que fique, não", () => {
    expect(podeGravar({ previa: previa([livre("2026-04-15")]), decisoes: {}, confirmouCapacidade: false, apenasLivres: false })).toBe(true)
    expect(podeGravar({ previa: previa([comUso("2026-04-15")]), decisoes: { "2026-04-15": "retirar" }, confirmouCapacidade: false, apenasLivres: false })).toBe(false)
    expect(podeGravar({ previa: previa([comUso("2026-04-15", [7])]), decisoes: { "2026-04-15": 7 }, confirmouCapacidade: false, apenasLivres: false })).toBe(true)
  })

  it("na alteração, uma data com uso impede", () => {
    expect(podeGravar({ previa: previa([livre("2026-04-15"), comUso("2026-04-22")]), decisoes: { "2026-04-22": "retirar" }, confirmouCapacidade: false, apenasLivres: true })).toBe(false)
  })

  it("acima da capacidade só com a confirmação (RN39)", () => {
    const p = previa([livre("2026-04-15")], { precisaConfirmar: true })
    expect(podeGravar({ previa: p, decisoes: {}, confirmouCapacidade: false, apenasLivres: false })).toBe(false)
    expect(podeGravar({ previa: p, decisoes: {}, confirmouCapacidade: true, apenasLivres: false })).toBe(true)
  })
})

describe("sala de outra data menor que os participantes (RN39)", () => {
  const cheia = (extra: Partial<disponibilidade.PreviaDaReserva> = {}) => previa([comUso("2026-04-15", [7])], { capacidade: { participantes: 40, capacidade: 60, situacao: "cabe" }, ...extra })

  it("lista a sala escolhida para a data cuja capacidade fica abaixo dos participantes", () => {
    expect(salasMenoresQueOsParticipantes(cheia(), { "2026-04-15": 7 })).toEqual([{ codigo: "S7", capacidade: 30 }])
  })

  it("não conta a data retirada, a sala que comporta nem a de capacidade desconhecida", () => {
    expect(salasMenoresQueOsParticipantes(cheia(), { "2026-04-15": "retirar" })).toEqual([])
    expect(salasMenoresQueOsParticipantes(cheia({ capacidade: { participantes: 20, capacidade: 60, situacao: "cabe" } }), { "2026-04-15": 7 })).toEqual([])
    const semCapacidade = previa([{ ...comUso("2026-04-15", [7]), outrasSalas: [{ id: 7, codigo: "S7", capacidade: null }] }], { capacidade: { participantes: 40, capacidade: 60, situacao: "cabe" } })
    expect(salasMenoresQueOsParticipantes(semCapacidade, { "2026-04-15": 7 })).toEqual([])
  })

  it("só grava com a confirmação, mesmo que a sala reservada comporte", () => {
    expect(podeGravar({ previa: cheia(), decisoes: { "2026-04-15": 7 }, confirmouCapacidade: false, apenasLivres: false })).toBe(false)
    expect(podeGravar({ previa: cheia(), decisoes: { "2026-04-15": 7 }, confirmouCapacidade: true, apenasLivres: false })).toBe(true)
  })
})

describe("rotuloDasFaixasResumidas", () => {
  it("junta as faixas do turno", () => {
    const f = (ordem: number, inicio: string, fim: string) => ({ id: ordem, ordem, turnoId: 1, turno: "Manhã", inicio, fim })
    expect(rotuloDasFaixasResumidas([f(2, "07:50", "08:40"), f(1, "07:00", "07:50")])).toBe("1ª e 2ª aulas da manhã (07:00 às 08:40)")
    expect(rotuloDasFaixasResumidas([f(3, "08:40", "09:30")])).toBe("3ª aula da manhã (08:40 às 09:30)")
    expect(rotuloDasFaixasResumidas([])).toBe("—")
  })
})
