import { type Executor, schema } from "@aloca/database"
import { and, count, eq } from "drizzle-orm"
import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { importar, planilhaModelo, previaDaImportacao } from "../../src/imports/imports"
import { formularioDaVistoria, salvarRascunho } from "../../src/inspection/inspections"
import { listarSalas } from "../../src/registry/rooms"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { importarTudo, resultados, type Valor, xlsx } from "./support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function semestreId(db: Executor, codigo: string) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
  return semestre.id
}
async function salaId(db: Executor, codigo: string) {
  const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
  return sala.id
}

/** A planilha de vistorias: sala, item, total presente, com problema, não verificado e problema encontrado. */
const planilha = (linhas: Valor[][]) => xlsx("vistorias", linhas)

/** Como a tela grava: só as linhas que a prévia mostrou incluindo ou atualizando (RN43). */
async function importarComoATela(ctx: Contexto, arquivo: Buffer, semestre: number) {
  const previa = await previaDaImportacao(ctx, { cadastro: "vistorias", arquivo, semestreId: semestre })
  const linhas = previa.linhas.filter((l) => l.acao === "inclui" || l.acao === "atualiza").map((l) => l.linha)
  const resultado = await importar(ctx, { cadastro: "vistorias", arquivo, semestreId: semestre, assinatura: previa.assinatura, linhas })
  return { previa, resultado }
}

/** A capacidade e os defeitos de cada sala, como o cadastro mostra (RN09, RN13). */
async function salas(ctx: Contexto, ...codigos: string[]) {
  const { itens } = await listarSalas(ctx, {})
  return Object.fromEntries(
    codigos.map((codigo) => {
      const sala = itens.find((s) => s.codigo === codigo)!
      return [codigo, { capacidade: sala.capacidade, defeitos: sala.defeitos }]
    }),
  )
}

async function vistoriaDa(ctx: Contexto, db: Executor, codigo: string, semestre: number) {
  return (await formularioDaVistoria(ctx, { salaId: await salaId(db, codigo), semestreId: semestre })).vistoria
}

// Duas salas como no formulário impresso: as cadeiras e os itens de cada uma. A BPRI-1-04 tem a
// vistoria de 2026.1 (40 cadeiras); a BQUI-1-08 nunca foi vistoriada.
const duasSalas = () =>
  planilha([
    ["BPRI-1-04", "Cadeiras", 40, 2, 0, "Duas cadeiras sem encosto"],
    ["BPRI-1-04", "Projetor", 1, 0, 0, null],
    ["BPRI-1-04", "Ar-condicionado", 2, 1, 0, "Não gela"],
    ["BPRI-1-04", "Quadro branco", 1, null, null, null],
    ["BPRI-1-04", "Tomadas", 6, 0, 0, null],
    ["BQUI-1-08", "cadeiras", 36, null, null, null],
    ["bqui-1-08", "projetor", "1", "1", null, "Lâmpada queimada"],
    ["BQUI-1-08", "Tomadas", 4, null, null, null],
  ])

describe("vistorias (RF092; RN09, RN13, RN43, RN44, RN50)", () => {
  it("records the inspection of the semester for each room of the spreadsheet with chairs and items (acceptance of RF092)", async () => {
    await emTransacao(async (db) => {
      // Dada a planilha com cadeiras e itens de cada sala,
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      expect(await salas(ctx, "BPRI-1-04", "BQUI-1-08")).toEqual({
        "BPRI-1-04": { capacidade: 40, defeitos: [] },
        "BQUI-1-08": { capacidade: null, defeitos: [] },
      })

      // quando importo,
      const { previa, resultado } = await importarTudo(ctx, "vistorias", await duasSalas(), semestre)
      expect(resultados(previa)).toEqual([
        [2, "inclui", "vistoria concluída: capacidade 40 → 38"],
        [3, "inclui", null],
        [4, "inclui", null],
        [5, "inclui", null],
        [6, "inclui", null],
        [7, "inclui", "vistoria concluída: capacidade não informada → 36"],
        [8, "inclui", null],
        [9, "inclui", null],
      ])
      expect(resultado).toEqual({ totais: { inclui: 8, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] })

      // então a vistoria do semestre fica registrada para cada sala listada.
      const bpri = await vistoriaDa(ctx, db, "BPRI-1-04", semestre)
      expect(bpri).toMatchObject({
        situacao: "concluida",
        semestre: { codigo: "2026.2" },
        cadeirasPresentes: 40,
        cadeirasComProblema: 2,
        cadeirasNaoVerificadas: 0,
        cadeirasEmCondicoes: 38,
        observacoes: "Duas cadeiras sem encosto",
      })
      expect(bpri!.itens.map((i) => [i.item, i.totalPresente, i.comProblema, i.naoVerificados, i.problema])).toEqual([
        ["Projetor", 1, 0, 0, null],
        ["Ar-condicionado", 2, 1, 0, "Não gela"],
        ["Quadro branco", 1, 0, 0, null],
        ["Tomadas", 6, 0, 0, null],
      ])
      const bqui = await vistoriaDa(ctx, db, "BQUI-1-08", semestre)
      expect(bqui).toMatchObject({ situacao: "concluida", cadeirasPresentes: 36, cadeirasEmCondicoes: 36, observacoes: null })
      expect(bqui!.itens.map((i) => [i.item, i.totalPresente, i.comProblema, i.problema])).toEqual([
        ["Projetor", 1, 1, "Lâmpada queimada"],
        ["Tomadas", 4, 0, null],
      ])
      // A capacidade é a das cadeiras em condições de uso (RN09); o item com problema é o defeito (RN13).
      expect(await salas(ctx, "BPRI-1-04", "BQUI-1-08")).toEqual({
        "BPRI-1-04": { capacidade: 38, defeitos: ["Ar-condicionado"] },
        "BQUI-1-08": { capacidade: 36, defeitos: ["Projetor"] },
      })
    })
  })

  it("shows why each line does not enter, keeps out every line of a room with a problem, and writes nothing in the preview (RF089, RN43)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      const previa = await previaDaImportacao(ctx, {
        cadastro: "vistorias",
        semestreId: semestre,
        arquivo: await planilha([
          ["BINF-T-02", "Cadeiras", 40, null, null, null],
          ["BPRI-9-99", "Cadeiras", 30, null, null, null],
          ["BPRI-1-11", "Cadeiras", 40, 0, 0, null],
          ["BPRI-1-11", "Lousa digital", 1, 0, 0, null],
          ["BPRI-1-11", "Retroprojetor", 1, 0, 0, null],
          ["BPRI-1-17", "Cadeiras", "quarenta", null, null, null],
          ["BPRI-1-17", "Projetor", 1, null, null, null],
          ["BPRI-1-21", "Projetor", 1, 1, 1, null],
          ["BPRI-1-24", "Tomadas", 6, 0, 0, "Uma solta"],
          ["BPRI-T-05", "Cadeiras", 50, null, null, null],
          ["BPRI-T-05", "Cadeira", 49, null, null, null],
          ["BPRI-T-01", "Cadeiras", 35, null, null, null],
          [null, "Projetor", 1, null, null, null],
          ["BINF-1-02", null, 1, null, null, null],
          ["BINF-1-03", "Projetor", null, 1, null, null],
          ["BINF-1-04", "Projetor", -1, null, null, null],
          ["BINF-1-05", "Projetor", 2.5, null, null, null],
        ]),
      })
      expect(resultados(previa)).toEqual([
        [2, "inclui", "vistoria concluída: capacidade 40"],
        [3, "problema", "Sala BPRI-9-99 não cadastrada"],
        [4, "problema", "A vistoria da BPRI-1-11 não entra: outra linha dela tem problema (linha 5)"],
        [5, "problema", "Item Lousa digital fora do catálogo de vistoria"],
        [6, "problema", "Item Retroprojetor fora do formulário de vistoria: devolva-o ao formulário, no catálogo, para contá-lo"],
        [7, "problema", "Total presente inválido: quarenta (use um número inteiro, 0 ou mais)"],
        [8, "problema", "A vistoria da BPRI-1-17 não entra: outra linha dela tem problema (linha 7)"],
        [9, "problema", "Com problema e não verificado somam mais que o total presente"],
        [10, "problema", "Problema encontrado sem unidade com problema: informe quantas estão com problema, ou apague o texto"],
        [11, "problema", "A vistoria da BPRI-T-05 não entra: outra linha dela tem problema (linha 12)"],
        [12, "problema", "Sala e item repetidos na planilha (linha 11)"],
        [13, "problema", "A BPRI-T-01 está desativada. Reative a sala para vistoriá-la."],
        [14, "problema", "Sala não informada"],
        [15, "problema", "Item não informado"],
        [16, "problema", "Total presente não informado"],
        [17, "problema", "Total presente inválido: -1 (use um número inteiro, 0 ou mais)"],
        [18, "problema", "Total presente inválido: 2.5 (use um número inteiro, 0 ou mais)"],
      ])
      expect(previa.totais).toEqual({ inclui: 1, atualiza: 0, sem_mudanca: 0, com_problema: 16 })
      expect(previa.colunas.map((c) => c.titulo)).toEqual(["Sala", "Item", "Total presente", "Com problema", "Não verificado", "Problema encontrado"])
      // A prévia não grava: a sala que entraria continua sem vistoria no semestre.
      expect(await vistoriaDa(ctx, db, "BINF-T-02", semestre)).toBeNull()
    })
  })

  it("updates the inspection of the room in the semester without duplicating it, line by line (RN44)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      await importarTudo(ctx, "vistorias", await duasSalas(), semestre)
      const antes = await vistoriaDa(ctx, db, "BPRI-1-04", semestre)

      // De novo a BPRI-1-04: uma cadeira consertada, o ar-condicionado também, e um ventilador contado.
      // O quadro branco e as tomadas não vêm na planilha e ficam como estão.
      const correcao = await planilha([
        ["BPRI-1-04", "Cadeiras", 40, 1, 0, "Uma cadeira sem encosto"],
        ["BPRI-1-04", "Projetor", 1, 0, 0, null],
        ["BPRI-1-04", "Ar-condicionado", 2, 0, 0, null],
        ["BPRI-1-04", "Ventilador", 2, 0, 0, null],
      ])
      const { previa, resultado } = await importarComoATela(ctx, correcao, semestre)
      expect(resultados(previa)).toEqual([
        [
          2,
          "atualiza",
          "capacidade: 38 → 39; com problema: 2 → 1; problema encontrado: Duas cadeiras sem encosto → Uma cadeira sem encosto",
        ],
        [3, "sem_mudanca", null],
        [4, "atualiza", "com problema: 1 → 0; problema encontrado: Não gela → vazio"],
        [5, "inclui", null],
      ])
      // A tela não manda a linha sem mudança, e o projetor fica como estava.
      expect(resultado.totais).toEqual({ inclui: 1, atualiza: 2, sem_mudanca: 0 })

      const depois = await vistoriaDa(ctx, db, "BPRI-1-04", semestre)
      expect(depois!.id).toBe(antes!.id)
      const [{ vistorias }] = await db
        .select({ vistorias: count() })
        .from(schema.vistoria)
        .where(and(eq(schema.vistoria.salaId, await salaId(db, "BPRI-1-04")), eq(schema.vistoria.semestreId, semestre)))
      expect(vistorias).toBe(1)
      expect(depois).toMatchObject({ situacao: "concluida", cadeirasComProblema: 1, observacoes: "Uma cadeira sem encosto" })
      expect(depois!.itens.map((i) => [i.item, i.totalPresente, i.comProblema, i.problema])).toEqual([
        ["Projetor", 1, 0, null],
        ["Ar-condicionado", 2, 0, null],
        ["Quadro branco", 1, 0, null],
        ["Tomadas", 6, 0, null],
        ["Ventilador", 2, 0, null],
      ])
      expect(await salas(ctx, "BPRI-1-04")).toEqual({ "BPRI-1-04": { capacidade: 39, defeitos: [] } })

      // A mesma planilha outra vez não muda nada.
      const deNovo = await importarTudo(ctx, "vistorias", correcao, semestre)
      expect(resultados(deNovo.previa).map(([, acao]) => acao)).toEqual(["sem_mudanca", "sem_mudanca", "sem_mudanca", "sem_mudanca"])
      expect(deNovo.resultado.totais).toEqual({ inclui: 0, atualiza: 0, sem_mudanca: 4 })
    })
  })

  it("keeps the inspection in draft, without changing the capacity nor the defects, with units not checked or without the chairs (RN50)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      const antes = await salas(ctx, "BPRI-1-07", "BPRI-2-05")
      const { previa } = await importarTudo(
        ctx,
        "vistorias",
        await planilha([
          ["BPRI-1-07", "Cadeiras", 30, 0, 2, null],
          ["BPRI-1-07", "Ar-condicionado", 2, 0, 0, null],
          ["BPRI-2-05", "Projetor", 1, 0, 0, null],
        ]),
        semestre,
      )
      expect(resultados(previa)).toEqual([
        [2, "inclui", "vistoria em rascunho (há unidades não verificadas): não muda a capacidade"],
        [3, "inclui", null],
        [4, "inclui", "vistoria em rascunho (sem a linha Cadeiras): não muda a capacidade"],
      ])
      expect((await vistoriaDa(ctx, db, "BPRI-1-07", semestre))!.situacao).toBe("rascunho")
      expect((await vistoriaDa(ctx, db, "BPRI-2-05", semestre))!.situacao).toBe("rascunho")
      // A BPRI-1-07 segue com a capacidade e o defeito da vistoria concluída de 2026.1.
      expect(antes["BPRI-1-07"]).toEqual({ capacidade: 30, defeitos: ["Ar-condicionado"] })
      expect(await salas(ctx, "BPRI-1-07", "BPRI-2-05")).toEqual(antes)

      // Conferidas as cadeiras, a vistoria se conclui; a linha do item, igual, não muda.
      const { previa: conferida } = await importarComoATela(
        ctx,
        await planilha([
          ["BPRI-1-07", "Cadeiras", 30, 0, 0, null],
          ["BPRI-1-07", "Ar-condicionado", 2, 0, 0, null],
        ]),
        semestre,
      )
      expect(resultados(conferida)).toEqual([
        [2, "atualiza", "vistoria concluída: capacidade 30; não verificado: 2 → 0"],
        [3, "sem_mudanca", null],
      ])
      expect((await vistoriaDa(ctx, db, "BPRI-1-07", semestre))!.situacao).toBe("concluida")
      expect(await salas(ctx, "BPRI-1-07")).toEqual({ "BPRI-1-07": { capacidade: 30, defeitos: [] } })
    })
  })

  it("concludes a complete draft even when no count changes", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      await salvarRascunho(ctx, { salaId: await salaId(db, "BQUI-1-08"), semestreId: semestre, cadeirasPresentes: 36 })
      const { previa, resultado } = await importarComoATela(ctx, await planilha([["BQUI-1-08", "Cadeiras", 36, 0, 0, null]]), semestre)
      expect(resultados(previa)).toEqual([[2, "atualiza", "vistoria concluída: capacidade não informada → 36"]])
      expect(resultado.totais.atualiza).toBe(1)
      expect((await vistoriaDa(ctx, db, "BQUI-1-08", semestre))!.situacao).toBe("concluida")
    })
  })

  it("does not take a concluded inspection back to draft, as on the screen", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestre = await semestreId(db, "2026.2")
      await importarTudo(ctx, "vistorias", await duasSalas(), semestre)
      const previa = await previaDaImportacao(ctx, {
        cadastro: "vistorias",
        semestreId: semestre,
        arquivo: await planilha([
          ["BPRI-1-04", "Cadeiras", 40, 2, 0, "Duas cadeiras sem encosto"],
          ["BPRI-1-04", "Projetor", 1, 0, 1, null],
        ]),
      })
      expect(resultados(previa)).toEqual([
        [2, "problema", "A vistoria da BPRI-1-04 não entra: outra linha dela tem problema (linha 3)"],
        [3, "problema", "A vistoria da BPRI-1-04 em 2026.2 já foi concluída e não volta a rascunho: confira as unidades não verificadas"],
      ])
    })
  })

  it("is in the Vistoria area and does not change a closed semester", async () => {
    await emTransacao(async (db) => {
      const arquivo = await duasSalas()
      const trabalho = await semestreId(db, "2026.2")
      const marina = await contextoDe(db, "marina.costa")
      await recusa(previaDaImportacao(marina, { cadastro: "vistorias", semestreId: trabalho, arquivo }), "sem_permissao")
      // Quem só consulta a vistoria ainda baixa a planilha modelo.
      expect((await planilhaModelo(marina, { cadastro: "vistorias", semestreId: trabalho })).nome).toBe("modelo_vistorias.xlsx")
      const joana = await contextoDe(db, "joana.prado")
      const encerrado = await semestreId(db, "2025.2")
      const erro = await recusa(previaDaImportacao(joana, { cadastro: "vistorias", semestreId: encerrado, arquivo }), "regra")
      expect(erro.message).toBe("O semestre 2025.2 já foi encerrado.")
      await recusa(previaDaImportacao(joana, { cadastro: "vistorias", arquivo }), "entrada_invalida")
    })
  })

  it("lists the items of the form and the semester in the instructions of the template", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const modelo = await planilhaModelo(ctx, { cadastro: "vistorias", semestreId: await semestreId(db, "2026.2") })
      const livro = new ExcelJS.Workbook()
      await livro.xlsx.load(new Uint8Array(modelo.conteudo).buffer)
      const instrucoes = livro.getWorksheet("Instruções")!.getColumn(1).values.join("\n")
      expect(instrucoes).toContain("As linhas da mesma sala formam a vistoria dela em 2026.2.")
      expect(instrucoes).toContain("Itens do formulário: Projetor, Ar-condicionado, Quadro branco, Tomadas, Ventilador, Computador do docente.")
      expect(instrucoes).toContain("Uma linha com a mesma sala e item que já existe no sistema atualiza o registro, sem duplicar.")
      expect(livro.getWorksheet("Dados")!.getRow(2).values).toEqual([
        undefined,
        "BPRI-1-03",
        "Cadeiras",
        "40",
        "2",
        "0",
        "Duas cadeiras sem encosto",
      ])
    })
  })
})
