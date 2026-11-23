import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirPapel } from "../../src/administration/roles"
import { listarUsuarios } from "../../src/administration/users"
import { listarUsosFixos, listarDestinacoes } from "../../src/allocation/fixed-uses"
import { importar, previaDaImportacao } from "../../src/imports/imports"
import { listarItensVistoria } from "../../src/inspection/catalog"
import { desativarCurso, incluirCurso, listarCursos } from "../../src/registry/courses"
import { listarDisciplinasForaDaSala } from "../../src/registry/out-of-class"
import { listarSalas } from "../../src/registry/rooms"
import { listarDiasSemAula, marcarDiaSemAula } from "../../src/semesters/school-days"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { csv, importarTudo, resultados, xlsx } from "./support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function semestreId(db: Executor, codigo: string) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
  return semestre.id
}

describe("blocos e salas (RF091; RN06, RN44)", () => {
  // As linhas de exemplo do protótipo, mais uma que muda o tipo e outra que desativa.
  const planilha = () =>
    xlsx("salas", [
      ["BPRI-1-03", "BPRI", null, "Sala convencional", null, "Ativa"],
      ["BPRI-2-21", "BPRI", null, "Sala convencional", null, null],
      ["BCUL-T-01", "BCUL", "Bloco de Cultura", "Sala convencional", null, "Ativa"],
      ["BINF-1-02", "BINF", null, "Laboratório", "LAB. 1-02 (40)", "Ativa"],
      ["BEXT-T-01", "BEXT", null, "Sala convencional", null, null],
      ["BPRI-1-24", "BPRI", null, "Sala convencional", null, "Desativada"],
      ["BQUI-2-04", "BINF", null, "Laboratório", null, null],
      ["BPRI-2-21", "BPRI", null, "Auditório", null, null],
      ["bpri-1-17", "bpri", null, "laboratorio", "LAB. 1-17", null],
      ["BQUI-1-08", "BQUI", null, "Sala convencional", null, "Desativada"],
      ["BPRI-1-3", "BPRI", null, "Sala convencional", null, null],
      ["BPRI-2-21", "BPRI", null, "Sala convencional", null, "Ativa"],
      ["BPRI-30-01", "BPRI", null, "Sala convencional", null, null],
    ])

  it("previews each line with the same rules as the screen", async () => {
    const previa = await emTransacao(async (db) => previaDaImportacao(await contextoDe(db, "joana.prado"), { cadastro: "salas", arquivo: await planilha() }))
    expect(resultados(previa)).toEqual([
      [2, "sem_mudanca", null],
      [3, "inclui", "sem capacidade até a vistoria"],
      [4, "inclui", "cria o Bloco de Cultura; sem capacidade até a vistoria"],
      [5, "sem_mudanca", null],
      [6, "problema", "Bloco BEXT não cadastrado: informe o nome do bloco para criá-lo"],
      [7, "problema", "A BPRI-1-24 é sala de referência da 912C: troque a sala dessas turmas antes de desativar."],
      [8, "problema", "O código começa com BQUI, mas a sigla do bloco é BINF"],
      [9, "problema", "Tipo inválido: Auditório (use Sala convencional ou Laboratório)"],
      [10, "atualiza", "tipo: Sala convencional → Laboratório; nome no horário: vazio → LAB. 1-17"],
      [11, "atualiza", "desativa"],
      [12, "problema", "Código BPRI-1-3 fora do padrão BLOCO-ANDAR-NÚMERO (RN06)"],
      [13, "problema", "Sala repetida na planilha (linha 3)"],
      [14, "problema", "Código da sala: O andar vai do térreo (0) ao 20º."],
    ])
  })

  it("creates the block and the rooms, updates by the code without duplicating, and keeps the capacity unknown", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const { resultado } = await importarTudo(ctx, "salas", await planilha())
      expect(resultado.totais).toEqual({ inclui: 2, atualiza: 2, sem_mudanca: 2 })
      const { itens } = await listarSalas(ctx, undefined)
      expect(itens.filter((s) => s.codigo === "BPRI-2-21")).toHaveLength(1)
      expect(itens.find((s) => s.codigo === "BCUL-T-01")).toMatchObject({ bloco: { sigla: "BCUL", nome: "Bloco de Cultura" }, andar: 0, capacidade: null })
      expect(itens.find((s) => s.codigo === "BPRI-1-17")).toMatchObject({ tipo: "laboratorio", nomeNoHorario: "LAB. 1-17" })
      expect(itens.find((s) => s.codigo === "BQUI-1-08")!.situacao).toBe("desativada")
      expect(itens.find((s) => s.codigo === "BPRI-1-24")!.situacao).toBe("ativa")
    })
  })

  it("keeps the name in the timetable when the cell is empty, and reactivates a room", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const { previa } = await importarTudo(
        ctx,
        "salas",
        csv([
          ["Código da sala", "Sigla do bloco", "Tipo", "Situação"],
          ["BINF-1-02", "BINF", "Laboratório", "Ativa"],
          ["BPRI-T-01", "BPRI", "Sala convencional", "Ativa"],
        ]),
      )
      expect(resultados(previa)).toEqual([
        [2, "sem_mudanca", null],
        [3, "atualiza", "reativa"],
      ])
      const { itens } = await listarSalas(ctx, undefined)
      expect(itens.find((s) => s.codigo === "BINF-1-02")!.nomeNoHorario).toBe("LAB. 1-02 (40)")
      expect(itens.find((s) => s.codigo === "BPRI-T-01")!.situacao).toBe("ativa")
    })
  })

  it("refuses a repeated room even when its first line has another problem", async () => {
    const previa = await emTransacao(async (db) =>
      previaDaImportacao(await contextoDe(db, "joana.prado"), {
        cadastro: "salas",
        arquivo: await xlsx("salas", [
          ["BPRI-2-22", "BPRI", null, "Auditório", null, null],
          ["BPRI-2-22", "BPRI", null, "Sala convencional", null, null],
        ]),
      }),
    )
    expect(resultados(previa)).toEqual([
      [2, "problema", "Tipo inválido: Auditório (use Sala convencional ou Laboratório)"],
      [3, "problema", "Sala repetida na planilha (linha 2)"],
    ])
  })
})

describe("cursos (RF094)", () => {
  it("creates and updates the courses by the code, with the level and the block of reference", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const { previa, resultado } = await importarTudo(
        ctx,
        "cursos",
        await xlsx("cursos", [
          ["DS", "Desenvolvimento de Sistemas", "Técnico integrado", "BINF"],
          ["ADM", "Administração", "Subsequente", "BPRI"],
          ["ELEJA", "Eletrotécnica PROEJA", "proeja", "BELE"],
          ["ECV", "Engenharia Civil", "Superior", "BEDI"],
          ["SI2", "Sistemas de Informação", "Superior", "BINF"],
          ["GEO", "Geoprocessamento", "Pós-graduação", null],
          ["MEC", "Mecânica", "Técnico integrado", "BMEC"],
          ["X", "Curso X", "Superior", null],
          ["LET", "Letras", "Técnico integrado", "BPRI"],
        ]),
      )
      expect(resultados(previa)).toEqual([
        [2, "sem_mudanca", null],
        [3, "inclui", null],
        [4, "inclui", null],
        [5, "atualiza", "bloco de referência: nenhum → BEDI"],
        [6, "problema", "Já existe um curso com esse nome."],
        [7, "problema", "Nível de ensino inválido: Pós-graduação (use Técnico integrado, Subsequente, PROEJA ou Superior)"],
        [8, "problema", "Bloco BMEC não cadastrado"],
        [9, "problema", "Sigla: A sigla deve ter de 2 a 8 letras ou números."],
        [10, "atualiza", "nível: Superior → Técnico integrado"],
      ])
      expect(resultado.totais).toEqual({ inclui: 2, atualiza: 2, sem_mudanca: 1 })
      const { itens } = await listarCursos(ctx, undefined)
      expect(itens.find((x) => x.sigla === "ELEJA")).toMatchObject({ nivel: "proeja", blocoReferencia: { sigla: "BELE" } })
      expect(itens.find((x) => x.sigla === "ECV")!.blocoReferencia?.sigla).toBe("BEDI")
    })
  })
})

describe("catálogo de vistoria (RF123)", () => {
  it("adds the new items and takes out or brings back the existing ones by name", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const { previa } = await importarTudo(
        ctx,
        "itens-vistoria",
        await xlsx("itens-vistoria", [
          ["Projetor", "No formulário"],
          ["Caixa de som", null],
          ["Retroprojetor", "Fora do formulário"],
          ["Cortina blackout", "Fora do formulário"],
          ["projetor", null],
          ["Lousa digital", "Quebrado"],
          ["Ventilador", "fora do formulario"],
          ["Retroprojetor ", null],
        ]),
      )
      expect(resultados(previa)).toEqual([
        [2, "sem_mudanca", null],
        [3, "inclui", null],
        [4, "sem_mudanca", null],
        [5, "inclui", "fora do formulário"],
        [6, "problema", "Item repetido na planilha (linha 2)"],
        [7, "problema", "Situação inválida: Quebrado (use No formulário ou Fora do formulário)"],
        [8, "atualiza", "sai do formulário"],
        [9, "problema", "Item repetido na planilha (linha 4)"],
      ])
      const { itens } = await listarItensVistoria(ctx, undefined)
      expect(itens.filter((i) => ["Caixa de som", "Cortina blackout", "Ventilador"].includes(i.nome)).map((i) => [i.nome, i.noFormulario])).toEqual([
        ["Ventilador", false],
        ["Caixa de som", true],
        ["Cortina blackout", false],
      ])
    })
  })

  it("is in the Vistoria area", async () => {
    await emTransacao(async (db) => {
      const arquivo = await xlsx("itens-vistoria", [["Caixa de som", null]])
      await recusa(previaDaImportacao(await contextoDe(db, "marina.costa"), { cadastro: "itens-vistoria", arquivo }), "sem_permissao")
    })
  })
})

describe("disciplinas fora da sala (RF123)", () => {
  it("adds the subjects that are not on the list yet", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const { previa } = await importarTudo(
        ctx,
        "disciplinas-fora-da-sala",
        csv([["Disciplina"], ["Educação Física"], ["Música"], ["Teatro"], [""], ["música"]]),
      )
      expect(resultados(previa)).toEqual([
        [2, "sem_mudanca", "Já está na lista"],
        [3, "inclui", null],
        [4, "inclui", null],
        [6, "problema", "Disciplina repetida na planilha (linha 3)"],
      ])
      expect((await listarDisciplinasForaDaSala(ctx, undefined)).itens.map((d) => d.nome)).toEqual([
        "Arte",
        "Educação Física",
        "Estudo das Artes",
        "Música",
        "Teatro",
      ])
    })
  })
})

describe("dias sem aula (RF123; RN36)", () => {
  it("marks the dates of the semester, and refuses dates out of it, Sundays and invalid dates", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const id = await semestreId(db, "2026.2")
      await marcarDiaSemAula(ctx, { data: "2026-10-15", motivo: "Dia do Professor" })
      const { previa, resultado } = await importarTudo(
        ctx,
        "dias-sem-aula",
        await xlsx("dias-sem-aula", [
          ["07/09/2026", "Independência"],
          [new Date(Date.UTC(2026, 9, 12)), "Nossa Senhora Aparecida"],
          ["15/11/2026", "Proclamação da República"],
          ["21/04/2026", "Tiradentes"],
          ["31/02/2026", "Recesso"],
          ["2026-09-07", "Repetida"],
          ["14/11/2026", "Recesso"],
          ["15/10/2026", "Dia do Professor (recesso)"],
          ["02/11/2026", null],
          ["15/10/2026 ", "Dia do Professor"],
        ]),
        id,
      )
      expect(resultados(previa)).toEqual([
        [2, "inclui", null],
        [3, "inclui", null],
        [4, "problema", "Domingo: já não tem aula regular"],
        [5, "problema", "Data fora do semestre 2026.2"],
        [6, "problema", "Data inválida: 31/02/2026 (use dd/mm/aaaa)"],
        [7, "problema", "Data repetida na planilha (linha 2)"],
        [8, "inclui", "sábado: só as aulas de sábado deixam a sala"],
        [9, "atualiza", "motivo: Dia do Professor → Dia do Professor (recesso)"],
        [10, "problema", "Motivo não informado"],
        [11, "problema", "Data repetida na planilha (linha 9)"],
      ])
      expect(resultado.totais).toEqual({ inclui: 3, atualiza: 1, sem_mudanca: 0 })
      const { itens } = await listarDiasSemAula(ctx, { semestreId: id })
      expect(itens.map((d) => [d.data, d.motivo])).toEqual([
        ["2026-09-07", "Independência"],
        ["2026-10-12", "Nossa Senhora Aparecida"],
        ["2026-10-15", "Dia do Professor (recesso)"],
        ["2026-11-14", "Recesso"],
      ])
    })
  })

  it("does not change a closed semester, and is in the Semestres area", async () => {
    await emTransacao(async (db) => {
      const arquivo = await xlsx("dias-sem-aula", [["07/09/2025", "Independência"]])
      const ctx = await contextoDe(db, "marina.costa")
      const erro = await recusa(previaDaImportacao(ctx, { cadastro: "dias-sem-aula", arquivo, semestreId: await semestreId(db, "2025.2") }), "regra")
      expect(erro.message).toBe("O semestre 2025.2 já foi encerrado.")
      await recusa(
        previaDaImportacao(await contextoDe(db, "joana.prado"), { cadastro: "dias-sem-aula", arquivo, semestreId: await semestreId(db, "2026.2") }),
        "sem_permissao",
      )
    })
  })
})

describe("usos fixos e destinações (RF095; RN28, RN31, RN33)", () => {
  it("registers the fixed uses and the assignments through the same rules as the screen", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const id = await semestreId(db, "2026.2")
      const { previa, resultado } = await importarTudo(
        ctx,
        "usos-fixos",
        await xlsx("usos-fixos", [
          ["Uso fixo", "BPRI-1-17", "Tarde", "Monitoria de Matemática", null],
          ["Uso fixo", "BPRI-T-05", "Noite", "Ensaios do coral do campus", null],
          ["Destinação", "BINF-1-07", "Noite", null, "SI"],
          ["Uso fixo", "BPRI-T-01", "Manhã", "Projeto de robótica", null],
          ["Destinação", "BPRI-2-05", "Tarde", null, "Medicina"],
          ["Empréstimo", "BPRI-1-11", "Manhã", "Grêmio", null],
          ["Uso fixo", "BPRI-9-99", "Noite", "Cursinho", null],
          ["Uso fixo", "BPRI-1-17", "tarde", "Outra", null],
          ["Uso fixo", "BPRI-2-05", "Madrugada", "Vigília", null],
          ["Destinação", "BPRI-2-20", "Noite", null, "matemática"],
          ["Uso fixo", "BPRI-1-11", "Manhã", null, null],
        ]),
        id,
      )
      expect(resultados(previa)).toEqual([
        [2, "inclui", null],
        [3, "inclui", null],
        [4, "inclui", null],
        [5, "problema", "A BPRI-T-01 está desativada."],
        [6, "problema", "Curso Medicina não cadastrado"],
        [7, "problema", "Tipo inválido: Empréstimo (use Uso fixo ou Destinação)"],
        [8, "problema", "Sala BPRI-9-99 não cadastrada"],
        [9, "problema", "Sala e turno repetidos na planilha (linha 2)"],
        [10, "problema", "Turno inválido: Madrugada (use Manhã, Tarde, Noite)"],
        [11, "inclui", null],
        [12, "problema", "Informe a atividade do uso fixo"],
      ])
      expect(resultado.totais.inclui).toBe(4)
      expect((await listarUsosFixos(ctx, { semestreId: id })).itens.map((u) => [u.sala.codigo, u.turno.nome, u.atividade])).toEqual([
        ["BPRI-1-17", "Tarde", "Monitoria de Matemática"],
        ["BPRI-T-05", "Noite", "Ensaios do coral do campus"],
      ])
      expect((await listarDestinacoes(ctx, { semestreId: id })).itens.map((d) => [d.sala.codigo, d.curso.sigla])).toEqual([
        ["BINF-1-07", "SI"],
        ["BPRI-2-20", "MAT"],
      ])
    })
  })

  it("replaces what the room already has in the shift, and keeps it when the new one does not fit", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const id = await semestreId(db, "2026.2")
      await importarTudo(ctx, "usos-fixos", await xlsx("usos-fixos", [["Uso fixo", "BPRI-1-17", "Tarde", "Monitoria de Matemática", null]]), id)
      const { previa } = await importarTudo(
        ctx,
        "usos-fixos",
        await xlsx("usos-fixos", [
          ["Destinação", "BPRI-1-17", "Tarde", null, "LET"],
          ["Uso fixo", "BPRI-1-17", "Manhã", "Monitoria de Física", null],
        ]),
        id,
      )
      expect(resultados(previa)).toEqual([
        [2, "atualiza", "substitui o uso fixo Monitoria de Matemática"],
        [3, "inclui", null],
      ])
      expect((await listarDestinacoes(ctx, { semestreId: id })).itens.map((d) => [d.sala.codigo, d.turno.nome, d.curso.sigla])).toEqual([
        ["BPRI-1-17", "Tarde", "LET"],
      ])
      const { previa: deNovo } = await importarTudo(
        ctx,
        "usos-fixos",
        await xlsx("usos-fixos", [
          ["Destinação", "BPRI-1-17", "Tarde", null, "Letras"],
          ["Uso fixo", "BPRI-1-17", "Manhã", "Monitoria de Química", null],
        ]),
        id,
      )
      expect(resultados(deNovo)).toEqual([
        [2, "sem_mudanca", null],
        [3, "atualiza", "atividade: Monitoria de Física → Monitoria de Química"],
      ])

      // A destinação a um curso desativado não entra, e o uso fixo da manhã continua.
      const geo = await incluirCurso(ctx, { sigla: "GEO", nome: "Geoprocessamento", nivel: "superior" })
      await desativarCurso(ctx, { id: geo.id })
      const recusada = await previaDaImportacao(ctx, {
        cadastro: "usos-fixos",
        semestreId: id,
        arquivo: await xlsx("usos-fixos", [["Destinação", "BPRI-1-17", "Manhã", null, "GEO"]]),
      })
      expect(resultados(recusada)).toEqual([[2, "problema", "O curso Geoprocessamento está desativado."]])
      expect((await listarUsosFixos(ctx, { semestreId: id })).itens.map((u) => [u.sala.codigo, u.turno.nome, u.atividade])).toEqual([
        ["BPRI-1-17", "Manhã", "Monitoria de Química"],
      ])
    })
  })

  it("keeps the old use when a confirmed replacement fails in the write, and writes the other lines", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const id = await semestreId(db, "2026.2")
      await importarTudo(ctx, "usos-fixos", await xlsx("usos-fixos", [["Uso fixo", "BPRI-1-17", "Tarde", "Monitoria de Matemática", null]]), id)
      const geo = await incluirCurso(ctx, { sigla: "GEO", nome: "Geoprocessamento", nivel: "superior" })
      const arquivo = await xlsx("usos-fixos", [
        ["Destinação", "BPRI-1-17", "Tarde", null, "GEO"],
        ["Uso fixo", "BPRI-T-05", "Noite", "Ensaios do coral do campus", null],
      ])
      const previa = await previaDaImportacao(ctx, { cadastro: "usos-fixos", semestreId: id, arquivo })
      expect(resultados(previa)).toEqual([
        [2, "atualiza", "substitui o uso fixo Monitoria de Matemática"],
        [3, "inclui", null],
      ])
      // Depois da prévia, o curso é desativado: a destinação falha já com o uso fixo tirado, e o ponto de salvamento o devolve.
      await desativarCurso(ctx, { id: geo.id })
      const resultado = await importar(ctx, { cadastro: "usos-fixos", semestreId: id, arquivo, assinatura: previa.assinatura, linhas: [2, 3] })
      expect(resultado).toMatchObject({ totais: { inclui: 1, atualiza: 0 }, recusadas: [{ linha: 2, problema: "O curso Geoprocessamento está desativado." }] })
      expect((await listarUsosFixos(ctx, { semestreId: id })).itens.map((u) => [u.sala.codigo, u.turno.nome, u.atividade])).toEqual([
        ["BPRI-1-17", "Tarde", "Monitoria de Matemática"],
        ["BPRI-T-05", "Noite", "Ensaios do coral do campus"],
      ])
      expect((await listarDestinacoes(ctx, { semestreId: id })).itens).toEqual([])
    })
  })

  it("refuses the room of reference of a class in the shift and the room with uses in the shift (RN31, RN33), without writing in the preview", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const id = await semestreId(db, "2026.1")
      const previa = await previaDaImportacao(ctx, {
        cadastro: "usos-fixos",
        semestreId: id,
        arquivo: await xlsx("usos-fixos", [
          ["Uso fixo", "BPRI-1-04", "Manhã", "Monitoria", null],
          ["Uso fixo", "BINF-1-02", "Manhã", "Monitoria", null],
          ["Uso fixo", "BPRI-1-21", "Manhã", "Monitoria", null],
        ]),
      })
      expect(resultados(previa)).toEqual([
        [2, "problema", "A BPRI-1-04 é sala de referência da 211C nesse turno. Troque a sala de referência da turma antes."],
        [3, "problema", expect.stringMatching(/^A BINF-1-02 já tem uso no turno da manhã em \d+ faixas do semestre\.$/)],
        [4, "atualiza", "atividade: Sala de projetos e monitoria → Monitoria"],
      ])
      // Nada mudou: a prévia não grava.
      const [uso] = await db
        .select({ atividade: schema.usoFixo.atividade })
        .from(schema.usoFixo)
        .innerJoin(schema.sala, eq(schema.sala.id, schema.usoFixo.salaId))
        .where(and(eq(schema.usoFixo.semestreId, id), eq(schema.sala.codigo, "BPRI-1-21"), eq(schema.usoFixo.turnoId, 1)))
      expect(uso.atividade).toBe("Sala de projetos e monitoria")
    })
  })

  it("is in the Alocação area", async () => {
    await emTransacao(async (db) => {
      const arquivo = await xlsx("usos-fixos", [["Uso fixo", "BPRI-1-17", "Tarde", "Monitoria", null]])
      await recusa(
        previaDaImportacao(await contextoDe(db, "joana.prado"), { cadastro: "usos-fixos", arquivo, semestreId: await semestreId(db, "2026.2") }),
        "sem_permissao",
      )
    })
  })
})

describe("usuários (RF096; RN45, RN46; RNF015)", () => {
  const planilha = () =>
    xlsx("usuarios", [
      ["Marina Costa", "marina.costa", "marina.costa@ifal.edu.br", "2134", "alocação; mapeamento", "Ativo"],
      ["Luíza Mendes", "Luiza.Mendes", "luiza.mendes@ifal.edu.br", null, "alocação", null],
      ["Carlos Dias", "carlos dias", "carlos.dias@ifal.edu.br", "2140", "alocação", null],
      ["Bruna Lopes", "bruna.lopes", "bruna.lopes@ifal.edu.br", "2141", "coordenação", null],
      ["Rodrigo Alves", "rodrigo.alves", "paulo.lima@ifal.edu.br", "2139", "mapeamento", null],
      ["Rogério Alves", "rogerio.alves", "rogerio.alves@ifal.edu.br", "2139", "mapeamento", "Ativo"],
      ["Tiago Ramos", "tiago.ramos", "tiago.ramos@ifal.edu.br", "2141", "mapeamento", "Inativo"],
      ["Sem E-mail", "sem.email", null, null, "mapeamento", null],
      ["Paulo Henrique Lima", "paulo.lima", "paulo.lima@ifal.edu.br", "2130", "mapeamento", null],
      ["Nova Pessoa", "nova.pessoa", "nova.pessoa@ifal.edu.br", null, "mapeamento", "Inativo"],
    ])

  it("creates the accounts with the generated password, shown once, and updates the roles and the situation", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const { previa, resultado } = await importarTudo(ctx, "usuarios", await planilha())
      expect(resultados(previa)).toEqual([
        [2, "atualiza", "papéis: alocação → alocação, mapeamento"],
        [3, "inclui", null],
        [4, "problema", expect.stringMatching(/^Usuário: /)],
        [5, "problema", "Papel não cadastrado: coordenação"],
        [6, "problema", "O e-mail paulo.lima@ifal.edu.br já é de outra conta."],
        [7, "atualiza", "reativa"],
        [8, "atualiza", "desativa"],
        [9, "problema", "E-mail: Informe um e-mail válido."],
        [10, "problema", "Nenhuma conta restaria ativa e com papel para alterar a Administração."],
        [11, "inclui", "inativo"],
      ])
      // A prévia não mostra senha nenhuma.
      expect(JSON.stringify(previa)).not.toMatch(/senha/i)
      expect(resultado.totais).toEqual({ inclui: 2, atualiza: 3, sem_mudanca: 0 })
      expect(resultado.senhas.map((s) => [s.login, s.nome])).toEqual([
        ["luiza.mendes", "Luíza Mendes"],
        ["nova.pessoa", "Nova Pessoa"],
      ])
      expect(resultado.senhas.every((s) => s.senha.length >= 16)).toBe(true)

      const { itens } = await listarUsuarios(ctx, undefined)
      const de = (login: string) => itens.find((u) => u.login === login)!
      expect(de("luiza.mendes")).toMatchObject({ email: "luiza.mendes@ifal.edu.br", ramal: null, ativo: true, papeis: [{ nome: "alocação" }] })
      expect(de("marina.costa").papeis.map((p) => p.nome)).toEqual(["alocação", "mapeamento"])
      expect(de("rogerio.alves").ativo).toBe(true)
      expect(de("tiago.ramos").ativo).toBe(false)
      expect(de("nova.pessoa").ativo).toBe(false)
      expect(itens.some((u) => u.login === "carlos dias" || u.login === "bruna.lopes")).toBe(false)
    })
  })

  it("tells apart roles whose names differ only inside parentheses", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      await incluirPapel(ctx, { nome: "Gestor (leitura)" })
      const edicao = await incluirPapel(ctx, { nome: "Gestor (edição)" })
      await importarTudo(ctx, "usuarios", await xlsx("usuarios", [["Nova Pessoa", "nova.pessoa", "nova.pessoa@ifal.edu.br", null, "gestor (EDIÇÃO)", null]]))
      const { itens } = await listarUsuarios(ctx, undefined)
      expect(itens.find((u) => u.login === "nova.pessoa")!.papeis).toEqual([{ id: edicao.id, nome: "Gestor (edição)" }])
    })
  })

  it("is only for whoever changes the Administração", async () => {
    await emTransacao(async (db) => {
      const arquivo = await planilha()
      const marina = await contextoDe(db, "marina.costa")
      await recusa(previaDaImportacao(marina, { cadastro: "usuarios", arquivo }), "sem_permissao")
      const paulo = await contextoDe(db, "paulo.lima")
      const previa = await previaDaImportacao(paulo, { cadastro: "usuarios", arquivo })
      const soConsulta = { ...paulo, permissoes: { ...paulo.permissoes, administracao: "consultar" as const } }
      await recusa(importar(soConsulta, { cadastro: "usuarios", arquivo, assinatura: previa.assinatura, linhas: [3] }), "sem_permissao")
    })
  })
})
