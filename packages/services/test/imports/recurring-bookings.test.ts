/**
 * Importação das reservas recorrentes por planilha modelo (RF095, RF088; RN11,
 * RN31, RN39, RN43, RN56). Hoje é 22/11/2026 (domingo): as séries são do
 * 2026.2, que vai até 18/12/2026 e não tem aulas na semente.
 */
import { type Executor, schema } from "@aloca/database"
import { importacao as c } from "@aloca/contracts"
import { and, count, eq } from "drizzle-orm"
import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { registrarUsoFixo } from "../../src/allocation/fixed-uses"
import { listarReservas, registrarReserva } from "../../src/availability/bookings"
import { ordensDasAulas } from "../../src/availability/bookings-import"
import { importar, planilhaModelo, previaDaImportacao } from "../../src/imports/imports"
import { marcarIndisponibilidade } from "../../src/registry/rooms"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"
import { importarTudo, resultados, titulos, type Valor, xlsx } from "./support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

const CADASTRO = "reservas-recorrentes"

async function idDe(db: Executor, tabela: "semestre" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : schema.sala.codigo
  const [linha] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return linha.id
}

/** Faixas de um turno do 2026.2, pela ordem (1 é a 1ª aula). */
async function faixas(db: Executor, turnoId: number, ordens: number[]) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/** Uma reserva da Grêmio numa data, como pré-condição. */
async function reservarAntes(ctx: Contexto, db: Executor, sala: string, data: string, turnoId: number, ordens: number[]) {
  await registrarReserva(ctx, {
    salaId: await idDe(db, "sala", sala),
    faixaIds: await faixas(db, turnoId, ordens),
    quando: { repeticao: "uma_data", data },
    responsavelNome: "Grêmio estudantil",
    responsavelVinculo: "estudantes",
    finalidade: "outra",
    participantesPrevistos: 20,
  })
}

/** Sala, dia, turno, aulas, de, até, responsável, vínculo, contato, finalidade e participantes. */
const linha = (mudar: Partial<Record<(typeof COLUNAS)[number], Valor>> = {}): Valor[] => {
  const base: Record<(typeof COLUNAS)[number], Valor> = {
    sala: "BPRI-1-11",
    dia: "Quarta",
    turno: "Tarde",
    aulas: "1-2",
    de: "25/11/2026",
    ate: "16/12/2026",
    responsavel: "Coordenação de Informática",
    vinculo: "setor do campus",
    contato: "2130",
    finalidade: "Aula extra",
    participantes: 15,
  }
  return COLUNAS.map((col) => (col in mudar ? mudar[col]! : base[col]))
}
const COLUNAS = ["sala", "dia", "turno", "aulas", "de", "ate", "responsavel", "vinculo", "contato", "finalidade", "participantes"] as const

const planilha = (...linhas: Valor[][]) => xlsx(CADASTRO, linhas)

async function totalDeReservas(db: Executor) {
  const [{ n }] = await db.select({ n: count() }).from(schema.reserva)
  return n
}

describe("planilha modelo das reservas recorrentes (RF088)", () => {
  it("downloads the template of recurring bookings with the Instruções and Dados sheets and one example line (RF088)", async () => {
    await emTransacao(async (db) => {
      // Dada a tela de reservas, quando peço a importação, posso baixar o modelo com uma linha de exemplo.
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const modelo = await planilhaModelo(ctx, { cadastro: CADASTRO, semestreId })
      expect(modelo).toMatchObject({ nome: "modelo_reservas_recorrentes.xlsx", tipo: c.TIPO_XLSX })

      const livro = new ExcelJS.Workbook()
      await livro.xlsx.load(new Uint8Array(modelo.conteudo).buffer)
      expect(livro.worksheets.map((a) => a.name)).toEqual(["Instruções", "Dados"])
      const dados = livro.getWorksheet("Dados")!
      expect((dados.getRow(1).values as Valor[]).slice(1)).toEqual(titulos(CADASTRO))
      expect((dados.getRow(2).values as Valor[]).slice(1)).toEqual([
        "BPRI-1-11",
        "Quarta",
        "Tarde",
        "1-2",
        "07/10/2026",
        "16/12/2026",
        "Coordenação de Informática",
        "setor do campus",
        "2130",
        "Evento",
        "15",
      ])
      expect(dados.rowCount).toBe(2)
      const instrucoes = livro.getWorksheet("Instruções")!.getColumn(1).values.join("\n")
      expect(instrucoes).toContain("dentro do semestre 2026.2 (03/08/2026 a 18/12/2026)")
      expect(instrucoes).toContain("ficam de fora e aparecem na conferência (RF078)")
      expect(instrucoes).toContain("gravar a linha confirma a reserva acima da capacidade (RN39)")
    })
  })
})

describe("importação das reservas recorrentes (RF095; RN31, RN39, RN43)", () => {
  it("records each line as a weekly series through the booking service, leaving out and listing the dates on which the room already has a use (RF095)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      // A BPRI-1-11 já tem uma reserva da Grêmio em 02/12, 1ª aula da tarde.
      await reservarAntes(ctx, db, "BPRI-1-11", "2026-12-02", 2, [1])
      const antes = await totalDeReservas(db)

      const arquivo = await planilha(linha(), linha({ sala: "BPRI-1-17", dia: "segunda-feira", turno: "manhã", aulas: "1ª e 3ª", de: "23/11/2026", ate: "14/12/2026", finalidade: "reposição", contato: null }))
      const previa = await previaDaImportacao(ctx, { cadastro: CADASTRO, arquivo, semestreId })
      expect(resultados(previa)).toEqual([
        [2, "inclui", "Toda quarta de 25/11 a 16/12: 3 datas; 1 data com uso fica de fora: 02/12 (Reserva: Outra (Grêmio estudantil))"],
        [3, "inclui", "Toda segunda de 23/11 a 14/12: 4 datas"],
      ])
      // A prévia não grava nada (RN43).
      expect(await totalDeReservas(db)).toBe(antes)

      const resultado = await importar(ctx, { cadastro: CADASTRO, arquivo, semestreId, assinatura: previa.assinatura, linhas: [2, 3] })
      expect(resultado).toEqual({ totais: { inclui: 2, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] })

      const { itens } = await listarReservas(ctx, { semestreId, busca: "Coordenação de Informática", pagina: 1, porPagina: 50 })
      expect(itens.map((r) => [r.sala.codigo, r.data, r.serie?.rotulo, r.finalidade, r.participantesPrevistos, r.responsavel.contato])).toEqual([
        ["BPRI-1-17", "2026-11-23", "Toda segunda de 23/11 a 14/12", "reposicao", 15, null],
        ["BPRI-1-11", "2026-11-25", "Toda quarta de 25/11 a 16/12", "aula_extra", 15, "2130"],
        ["BPRI-1-17", "2026-11-30", "Toda segunda de 23/11 a 14/12", "reposicao", 15, null],
        ["BPRI-1-17", "2026-12-07", "Toda segunda de 23/11 a 14/12", "reposicao", 15, null],
        ["BPRI-1-11", "2026-12-09", "Toda quarta de 25/11 a 16/12", "aula_extra", 15, "2130"],
        ["BPRI-1-17", "2026-12-14", "Toda segunda de 23/11 a 14/12", "reposicao", 15, null],
        ["BPRI-1-11", "2026-12-16", "Toda quarta de 25/11 a 16/12", "aula_extra", 15, "2130"],
      ])
      expect(itens[0].faixas.map((f) => [f.turno, f.ordem])).toEqual([
        ["Manhã", 1],
        ["Manhã", 3],
      ])
    })
  })

  it("checks each occurrence: a line that collides with an earlier line, a fixed use or an unavailability leaves those dates out or is refused (RF095, RN12, RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      // A BPRI-1-21 tem monitoria a tarde toda o semestre; a BPRI-1-24 fica indisponível de 07/12 a 11/12.
      await registrarUsoFixo(ctx, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-21"), turnoId: 2, atividade: "Monitoria de Física" })
      await marcarIndisponibilidade(ctx, { salaId: await idDe(db, "sala", "BPRI-1-24"), de: "2026-12-07", ate: "2026-12-11", motivo: "Pintura" })

      const arquivo = await planilha(
        linha(),
        linha({ responsavel: "Núcleo de Arte", aulas: "2", de: "01/12/2026" }),
        linha({ sala: "BPRI-1-21" }),
        linha({ sala: "BPRI-1-24", dia: "Terça" }),
      )
      const { previa, resultado } = await importarTudo(ctx, CADASTRO, arquivo, semestreId)
      expect(resultados(previa)).toEqual([
        [2, "inclui", "Toda quarta de 25/11 a 16/12: 4 datas"],
        // A linha 3 vê a série da linha 2 nas mesmas faixas: todas as datas têm uso.
        [
          3,
          "problema",
          "Todas as 3 datas da série têm uso nessas aulas: 02/12 (Reserva: Aula extra (Coordenação de Informática)), 09/12 (Reserva: Aula extra (Coordenação de Informática)), 16/12 (Reserva: Aula extra (Coordenação de Informática)) (RN31)",
        ],
        [
          4,
          "problema",
          "Todas as 4 datas da série têm uso nessas aulas: 25/11 (Uso fixo: Monitoria de Física), 02/12 (Uso fixo: Monitoria de Física), 09/12 (Uso fixo: Monitoria de Física), 16/12 (Uso fixo: Monitoria de Física) (RN31)",
        ],
        [5, "inclui", "Toda terça de 01/12 a 15/12: 2 datas; 1 data com uso fica de fora: 08/12 (Sala indisponível: Pintura)"],
      ])
      expect(resultado.totais).toEqual({ inclui: 2, atualiza: 0, sem_mudanca: 0 })
    })
  })

  it("shows the participants above the chairs in the line, and recording the line confirms it (RN39)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      // A BPRI-1-07 tem 30 cadeiras; a BQUI-1-08 nunca foi vistoriada.
      const arquivo = await planilha(linha({ sala: "BPRI-1-07", participantes: 45 }), linha({ sala: "BQUI-1-08" }))
      const { previa } = await importarTudo(ctx, CADASTRO, arquivo, semestreId)
      expect(resultados(previa)).toEqual([
        [2, "inclui", "Toda quarta de 25/11 a 16/12: 4 datas; 45 participantes para 30 cadeiras na BPRI-1-07: gravar a linha confirma a reserva acima da capacidade (RN39)"],
        [3, "inclui", "Toda quarta de 25/11 a 16/12: 4 datas; A BQUI-1-08 ainda não tem a capacidade da vistoria: confira se os participantes cabem nela"],
      ])
      const gravadas = await db
        .select({ confirmada: schema.reserva.acimaCapacidadeConfirmada })
        .from(schema.reserva)
        .where(and(eq(schema.reserva.salaId, await idDe(db, "sala", "BPRI-1-07")), eq(schema.reserva.responsavelNome, "Coordenação de Informática")))
      expect(gravadas).toEqual(Array(4).fill({ confirmada: true }))
    })
  })

  it("does not duplicate a series that is imported again (RF095, RN44)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      await reservarAntes(ctx, db, "BPRI-1-11", "2026-12-02", 2, [1])
      const arquivo = await planilha(linha())
      await importarTudo(ctx, CADASTRO, arquivo, semestreId)
      const depois = await totalDeReservas(db)

      const { previa, resultado } = await importarTudo(ctx, CADASTRO, arquivo, semestreId)
      expect(resultados(previa)).toEqual([[2, "sem_mudanca", "A série já está nas reservas."]])
      expect(resultado.totais).toEqual({ inclui: 0, atualiza: 0, sem_mudanca: 1 })
      expect(await totalDeReservas(db)).toBe(depois)
    })
  })

  it("gives the reason of each line with a problem and writes nothing (RF089; RN11, RN56)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const antes = await totalDeReservas(db)
      const arquivo = await planilha(
        linha({ sala: "BXXX-1-01" }),
        linha({ sala: "BPRI-T-01" }),
        linha({ dia: "Domingo" }),
        linha({ turno: "Madrugada" }),
        linha({ aulas: "1 a 2" }),
        linha({ aulas: "7" }),
        linha({ de: "31/02/2026" }),
        linha({ de: "16/12/2026", ate: "25/11/2026" }),
        linha({ ate: "23/12/2026" }),
        linha({ de: "16/11/2026" }),
        linha({ de: "26/11/2026", ate: "01/12/2026" }),
        linha({ responsavel: null }),
        linha({ vinculo: "" }),
        linha({ finalidade: "Festa" }),
        linha({ participantes: 0 }),
        linha({ participantes: "muitos" }),
        linha({ sala: "BPRI-1-04" }),
        linha({ sala: "bpri-1-04" }),
      )
      const previa = await previaDaImportacao(ctx, { cadastro: CADASTRO, arquivo, semestreId })
      expect(resultados(previa)).toEqual([
        [2, "problema", "Sala BXXX-1-01 não cadastrada"],
        [3, "problema", "A BPRI-T-01 está desativada e não recebe reservas (RN11)."],
        [4, "problema", "Dia inválido: Domingo (use Segunda a Sábado)"],
        [5, "problema", "Turno inválido: Madrugada (use Manhã, Tarde ou Noite)"],
        [6, "problema", "Aulas inválidas: 1 a 2 (use 1, 1-2 ou 1;3)"],
        [7, "problema", "Aulas fora das faixas de horário da tarde no semestre 2026.2: a tarde tem 6 aulas"],
        [8, "problema", "Data De inválida: 31/02/2026 (use dd/mm/aaaa)"],
        [9, "problema", "A data De vem depois da data Até"],
        [10, "problema", "As datas ficam fora do semestre 2026.2 (03/08/2026 a 18/12/2026)"],
        [11, "problema", "A série começaria em 18/11/2026, que já passou: as datas passadas são só para consulta (RN56). Comece a série de hoje em diante"],
        [12, "problema", "Nenhuma quarta entre 26/11/2026 e 01/12/2026"],
        [13, "problema", "Responsável não informado"],
        [14, "problema", "Vínculo do responsável não informado"],
        [15, "problema", "Finalidade inválida: Festa (use Aula extra, Reposição, Evento ou Outra)"],
        [16, "problema", "Participantes inválido: 0 (use um número inteiro maior que zero)"],
        [17, "problema", "Participantes inválido: muitos (use um número inteiro maior que zero)"],
        [18, "inclui", "Toda quarta de 25/11 a 16/12: 4 datas"],
        [19, "problema", "Série repetida na planilha (linha 18)"],
      ])
      expect(previa.totais).toEqual({ inclui: 1, atualiza: 0, sem_mudanca: 0, com_problema: 17 })
      expect(await totalDeReservas(db)).toBe(antes)
    })
  })

  it("is imported only by whoever changes the bookings, in a semester that is not closed (RN43, RN45)", async () => {
    await emTransacao(async (db) => {
      const joana = await contextoDe(db, "joana.prado")
      const marina = await contextoDe(db, "marina.costa")
      const arquivo = await planilha(linha())
      await recusa(previaDaImportacao(joana, { cadastro: CADASTRO, arquivo, semestreId: await idDe(db, "semestre", "2026.2") }), "sem_permissao")
      const encerrado = await recusa(previaDaImportacao(marina, { cadastro: CADASTRO, arquivo, semestreId: await idDe(db, "semestre", "2025.2") }), "regra")
      expect(encerrado.message).toBe("O semestre 2025.2 já foi encerrado.")
    })
  })
})

describe("ordensDasAulas", () => {
  it("reads one class, a range and a list, with or without the ordinal sign", () => {
    expect(ordensDasAulas("1")).toEqual([1])
    expect(ordensDasAulas("1-3")).toEqual([1, 2, 3])
    expect(ordensDasAulas("3;1")).toEqual([1, 3])
    expect(ordensDasAulas("1ª e 2ª")).toEqual([1, 2])
    expect(ordensDasAulas("1, 2, 2")).toEqual([1, 2])
    expect(ordensDasAulas("")).toBeNull()
    expect(ordensDasAulas("3-1")).toBeNull()
    expect(ordensDasAulas("0")).toBeNull()
    expect(ordensDasAulas("manhã")).toBeNull()
  })
})
