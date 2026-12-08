/**
 * Documentos do Mapa de salas (UC40, UC43; RF062 a RF064, RF066; RNF009):
 * o mapa em PDF, XLSX e CSV, com os filtros, e as placas das salas. O PDF é
 * conferido pelo HTML que vai ao Gotenberg; a conversão de verdade fica em
 * `test/gotenberg`.
 */
import { type Executor, schema } from "@aloca/database"
import ExcelJS from "exceljs"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirBloco } from "../../src/registry/blocks"
import { desativarSala, incluirSala } from "../../src/registry/rooms"
import { exportarMapa, gerarPlacas, montarPlacas } from "../../src/map/documents"
import { divulgarMapa } from "../../src/map/map"
import { registrarUsoFixo } from "../../src/allocation/fixed-uses"
import type { EntradaInvalida } from "../../src/errors"
import { comArquivos } from "../files-support"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala" | "bloco", valor: string) {
  const coluna =
    tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : tabela === "bloco" ? schema.bloco.sigla : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** As linhas do CSV, sem o BOM, separadas por ponto e vírgula. */
function todasAsLinhasDoCsv(conteudo: Buffer) {
  const texto = conteudo.toString("utf8")
  expect(texto.startsWith("﻿")).toBe(true)
  return texto
    .slice(1)
    .trimEnd()
    .split("\r\n")
    .map((l) => l.split(";"))
}

/** A tabela das salas: até a linha vazia que separa as turmas sem sala. */
function linhasDoCsv(conteudo: Buffer) {
  const linhas = todasAsLinhasDoCsv(conteudo)
  const vazia = linhas.findIndex((l) => l.join("") === "")
  return vazia < 0 ? linhas : linhas.slice(0, vazia)
}

describe("exportar o mapa (UC40; RF064; RNF009)", () => {
  it("exports the whole map as UTF-8 CSV, by block and floor, with the text of each cell", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const arquivo = await exportarMapa(ctx, { semestreId: await idDe(db, "semestre", "2026.1"), formato: "csv" })
      expect(arquivo).toMatchObject({ nome: "mapa_salas_2026.1.csv", tipo: "text/csv; charset=utf-8" })
      const linhas = linhasDoCsv(arquivo.conteudo)
      expect(linhas[0]).toEqual(["Bloco", "Andar", "Sala", "Cadeiras", "Manhã", "Tarde", "Noite"])
      expect(linhas).toHaveLength(26)
      const bpri104 = linhas.find((l) => l[2] === "BPRI-1-04")!
      expect(bpri104).toEqual(["Bloco Principal", "1º andar", "BPRI-1-04", expect.stringMatching(/^\d+$/), "211C", "221C", "3º P de Letras"])
      // Os acentos passam inteiros e a sala sem capacidade sai com "?" (RF006).
      expect(linhas.find((l) => l[2] === "BPRI-T-05")![4]).toBe("Núcleo de Estudos Afro-Brasileiros e Indígenas")
      expect(linhas.find((l) => l[2] === "BPRI-1-03")![3]).toBe("?")
      // Depois da tabela, as turmas sem sala de referência.
      expect(todasAsLinhasDoCsv(arquivo.conteudo).slice(27)).toEqual([
        ["Turma sem sala", "Curso", "Turno"],
        ["1º P de Gestão de Turismo", expect.any(String), "Noite"],
        ["911C", expect.any(String), "Manhã"],
        ["913C", expect.any(String), "Manhã"],
      ])
    })
  })

  it("filters by block, course and shift, and names the file after the filter (RF064)", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      const quimica = await exportarMapa(ctx, { semestreId, blocoId: await idDe(db, "bloco", "BQUI"), formato: "csv" })
      expect(linhasDoCsv(quimica.conteudo).slice(1).map((l) => l[2])).toEqual(["BQUI-1-08", "BQUI-1-13", "BQUI-2-04"])
      expect(quimica.nome).toMatch(/^mapa_salas_2026\.1_bloco_.*quimica.*\.csv$/)

      // Com um turno só, as colunas da turma, do curso, dos alunos e da observação.
      const noite = await exportarMapa(ctx, { semestreId, turnoId: 3, cursoId: await idDe(db, "curso", "LET"), formato: "csv" })
      const linhas = linhasDoCsv(noite.conteudo)
      expect(linhas[0]).toEqual(["Bloco", "Andar", "Sala", "Cadeiras", "Turma", "Curso", "Alunos considerados", "Observação"])
      expect(linhas.find((l) => l[2] === "BPRI-1-04")!.slice(4, 6)).toEqual(["3º P de Letras", "Letras"])
      expect(noite.nome).toBe("mapa_salas_2026.1_letras_noite.csv")
    })
  })

  it("exports a spreadsheet with numbers where the cells are numbers", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const arquivo = await exportarMapa(ctx, { semestreId: await idDe(db, "semestre", "2026.1"), formato: "xlsx" })
      expect(arquivo.nome).toBe("mapa_salas_2026.1.xlsx")
      expect(arquivo.tipo).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      const livro = new ExcelJS.Workbook()
      await livro.xlsx.load(arquivo.conteudo as unknown as ArrayBuffer)
      const folha = livro.getWorksheet("Mapa")!
      expect(folha.getCell("A1").value).toBe("SALAS - TURMAS - 2026.1/2026.2")
      expect((folha.getRow(4).values as unknown[]).slice(1)).toEqual(["Bloco", "Andar", "Sala", "Cadeiras", "Manhã", "Tarde", "Noite"])
      const linha = folha.getRows(5, folha.rowCount - 4)!.find((r) => r.getCell(3).value === "BPRI-1-04")!
      expect(typeof linha.getCell(4).value).toBe("number")
      expect(linha.getCell(7).value).toBe("3º P de Letras")
      expect(livro.getWorksheet("Turmas sem sala")!.getRow(2).getCell(1).value).toBe("1º P de Gestão de Turismo")
    })
  })

  it("sends the map to the PDF converter in the D.A.A layout, escaping what people typed", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "paulo.lima"))
      const semestreId = await idDe(db, "semestre", "2026.2")
      await registrarUsoFixo(ctx, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-17"), turnoId: 2, atividade: "<script>alert(1)</script> & cia" })
      const arquivo = await exportarMapa(ctx, { semestreId, formato: "pdf" })
      expect(arquivo).toMatchObject({ nome: "mapa_salas_2026.2.pdf", tipo: "application/pdf" })
      const html = ctx.pdf.gerados[0]
      expect(html).toContain("@page { size: A4 landscape")
      expect(html).toContain("SALAS - TURMAS - 2026.1/2026.2")
      expect(html).toContain("Bloco Principal · 1º andar")
      expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; cia")
      expect(html).not.toContain("<script>")
      expect(html).toContain("sem versão divulgada")

      await divulgarMapa(ctx, { semestreId })
      await exportarMapa(ctx, { semestreId, formato: "pdf" })
      expect(ctx.pdf.gerados[1]).toContain("Mapa de salas, versão 1")
    })
  })

  it("refuses an unknown format, block or course", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      const erro = (await recusa(exportarMapa(ctx, { semestreId, formato: "docx" } as never), "entrada_invalida")) as EntradaInvalida
      expect(erro.campos.formato).toEqual(["Escolha PDF, XLSX ou CSV."])
      await recusa(exportarMapa(ctx, { semestreId, blocoId: 999, formato: "csv" }), "nao_encontrado")
      await recusa(exportarMapa(ctx, { semestreId, cursoId: 999, formato: "csv" }), "nao_encontrado")
      await recusa(exportarMapa(ctx, { semestreId: 999, formato: "csv" }), "nao_encontrado")
    })
  })

  it("is exported by whoever can see the map", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "joana.prado"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      expect((await exportarMapa(ctx, { semestreId, formato: "csv" })).conteudo.byteLength).toBeGreaterThan(0)
      const semAcesso = { ...ctx, permissoes: { ...ctx.permissoes, mapa_de_salas: "sem_acesso" as const } }
      await recusa(exportarMapa(semAcesso, { semestreId, formato: "csv" }), "sem_permissao")
    })
  })
})

describe("placas das salas (UC43; RF066)", () => {
  it("shows the weekly grid of the room by day and shift, with subject, teachers and class", async () => {
    await emTransacao(async (db) => {
      const semestreId = await idDe(db, "semestre", "2026.1")
      const { placas, nome } = await montarPlacas(db, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-03") })
      expect(nome).toBe("placa_bpri-1-03_2026.1.pdf")
      const [placa] = placas.placas
      expect(placa.sala).toMatchObject({ codigo: "BPRI-1-03", bloco: "Bloco Principal", andar: 1, capacidade: null })
      expect(placa.dias).toEqual([1, 2, 3, 4, 5])
      expect(placa.turnos.map((t) => t.nome)).toEqual(["Manhã", "Tarde", "Noite"])

      // Dada a grade da BPRI-1-03, a placa traz Química na segunda, 1ª aula da tarde (RF066).
      const tarde = placa.turnos.find((t) => t.nome === "Tarde")!
      expect(tarde.faixas[0].ordem).toBe(1)
      const naSegunda = tarde.faixas[0].usos[0]
      expect(naSegunda).toEqual([{ tipo: "aula", disciplina: expect.stringContaining("Química"), docentes: expect.any(Array), turma: "921C" }])
      const comDocente = placa.turnos.flatMap((t) => t.faixas.flatMap((f) => f.usos.flat())).find((u) => u.tipo === "aula" && u.docentes.length)
      expect(comDocente).toBeDefined()
    })
  })

  it("RF068: the free slots of the BPRI-1-03 say when the 921C is in a lab, apart from Physical Education or Art", async () => {
    await emTransacao(async (db) => {
      const { placas } = await montarPlacas(db, { semestreId: await idDe(db, "semestre", "2026.1"), salaId: await idDe(db, "sala", "BPRI-1-03") })
      const tarde = placas.placas[0].turnos.find((t) => t.nome === "Tarde")!
      const livres = tarde.faixas.flatMap((f) => (f.livres ?? []).map((livre, dia) => ({ livre, usos: f.usos[dia] })))
      // Só a faixa sem uso diz por que está livre.
      expect(livres.every(({ livre, usos }) => livre === null || usos.length === 0)).toBe(true)
      const marcas = livres.flatMap(({ livre }) => (livre ? [livre] : []))
      expect(marcas.filter((m) => m.rotulo === "Turma em laboratório").length).toBeGreaterThan(0)
      expect(marcas.filter((m) => m.rotulo === "Turma em laboratório").every((m) => m.detalhe.startsWith("921C · "))).toBe(true)
      const foraDaSala = marcas.filter((m) => m.detalhe === "921C · fora da sala")
      expect(foraDaSala.length).toBeGreaterThan(0)
      expect(foraDaSala.every((m) => m.rotulo !== "Turma em laboratório")).toBe(true)
    })
  })

  it("puts the fixed use in every slot of its shift", async () => {
    await emTransacao(async (db) => {
      const { placas } = await montarPlacas(db, { semestreId: await idDe(db, "semestre", "2026.1"), salaId: await idDe(db, "sala", "BPRI-T-05") })
      const manha = placas.placas[0].turnos.find((t) => t.nome === "Manhã")!
      for (const faixa of manha.faixas) {
        for (const usos of faixa.usos) expect(usos).toEqual([{ tipo: "uso_fixo", atividade: "Núcleo de Estudos Afro-Brasileiros e Indígenas" }])
      }
    })
  })

  it("makes one PDF with a sign per page for every active room of a block", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      const blocoId = await idDe(db, "bloco", "BQUI")
      const { placas, nome } = await montarPlacas(db, { semestreId, blocoId })
      expect(nome).toBe("placas_2026.1_bqui.pdf")
      expect(placas.placas.map((p) => p.sala.codigo)).toEqual(["BQUI-1-08", "BQUI-1-13", "BQUI-2-04"])

      const arquivo = await gerarPlacas(ctx, { semestreId, blocoId })
      expect(arquivo).toMatchObject({ nome: "placas_2026.1_bqui.pdf", tipo: "application/pdf" })
      const html = ctx.pdf.gerados[0]
      expect(html.match(/<section class="placa">/g)).toHaveLength(3)
      expect(html).toContain("@page { size: A4 portrait")
      expect(html).toContain("break-after: page")

      const todas = await montarPlacas(db, { semestreId })
      expect(todas.nome).toBe("placas_2026.1.pdf")
      const ativas = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.situacao, "ativa"))
      expect(todas.placas.placas).toHaveLength(ativas.length)
      expect(todas.placas.placas[0].sala.codigo).toBe("BEDI-T-06")
    })
  })

  it("leaves out the rooms without lessons or fixed uses when asked, but never the room asked by id", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "paulo.lima"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      const temUso = (p: { turnos: { faixas: { usos: unknown[][] }[] }[] }) => p.turnos.some((t) => t.faixas.some((f) => f.usos.some((u) => u.length > 0)))
      const todas = await montarPlacas(db, { semestreId })
      const filtradas = await montarPlacas(db, { semestreId, soComUso: true })
      expect(filtradas.placas.placas.map((p) => p.sala.codigo)).toEqual(todas.placas.placas.filter(temUso).map((p) => p.sala.codigo))

      // Um bloco novo, com uma sala sem aula nenhuma.
      const bloco = await incluirBloco(ctx, { sigla: "BNOV", nome: "Bloco Novo" })
      const sala = await incluirSala(ctx, { blocoId: bloco.id, andar: 0, numero: "01", tipo: "convencional", nomeNoHorario: null })
      const erro = await recusa(gerarPlacas(ctx, { semestreId, blocoId: bloco.id, soComUso: true }), "regra")
      expect(erro.message).toBe("Nenhuma sala com aula ou uso fixo nesse escopo.")
      expect((await montarPlacas(db, { semestreId, salaId: sala.id, soComUso: true })).placas.placas).toHaveLength(1)
    })
  })

  it("refuses a deactivated room, a block without active rooms and unknown ids", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "paulo.lima"))
      const semestreId = await idDe(db, "semestre", "2026.2")
      const salaId = await idDe(db, "sala", "BQUI-1-08")
      await desativarSala(ctx, { id: salaId })
      await recusa(gerarPlacas(ctx, { semestreId, salaId }), "regra")
      const vazio = await incluirBloco(ctx, { sigla: "BNOV", nome: "Bloco Novo" })
      const erro = await recusa(gerarPlacas(ctx, { semestreId, blocoId: vazio.id }), "regra")
      expect(erro.message).toContain("não tem salas ativas")
      await recusa(gerarPlacas(ctx, { semestreId, salaId: 999_999 }), "nao_encontrado")
      await recusa(gerarPlacas(ctx, { semestreId, blocoId: 999 }), "nao_encontrado")
      await recusa(gerarPlacas(ctx, { semestreId: 999, salaId }), "nao_encontrado")
      expect(ctx.pdf.gerados).toHaveLength(0)
    })
  })

  it("refuses a room and a block together, and checks the permission", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "joana.prado"))
      const semestreId = await idDe(db, "semestre", "2026.1")
      const erro = (await recusa(gerarPlacas(ctx, { semestreId, salaId: 1, blocoId: 1 }), "entrada_invalida")) as EntradaInvalida
      expect(erro.campos.blocoId).toEqual(["Escolha uma sala ou um bloco, não os dois."])
      await recusa(gerarPlacas(ctx, { semestreId: "2026.1" } as never), "entrada_invalida")
      expect((await gerarPlacas(ctx, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-04") })).nome).toBe("placa_bpri-1-04_2026.1.pdf")
      const semAcesso = { ...ctx, permissoes: { ...ctx.permissoes, mapa_de_salas: "sem_acesso" as const } }
      await recusa(gerarPlacas(semAcesso, { semestreId }), "sem_permissao")
    })
  })
})
