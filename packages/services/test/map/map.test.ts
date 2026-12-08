import { comAutor, type Executor, schema } from "@aloca/database"
import type { mapa as m } from "@aloca/contracts"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { registrarEstimativa, incluirTurma } from "../../src/allocation/classes"
import { registrarUsoFixo, removerDestinacao, removerUsoFixo } from "../../src/allocation/fixed-uses"
import { alocarSalaDeReferencia, sugestoesDeSala, trocarSalaAPartirDe } from "../../src/allocation/reference-room"
import { cancelarReserva } from "../../src/availability/bookings"
import { hoje } from "../../src/common"
import { EntradaInvalida } from "../../src/errors"
import { diaDoMapa } from "../../src/map/map-read"
import { divulgarMapa, mapaDoSemestre, versoesDoMapa } from "../../src/map/map"
import { desativarSala } from "../../src/registry/rooms"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala" | "bloco", valor: string) {
  const coluna =
    tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : tabela === "bloco" ? schema.bloco.sigla : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** O conteúdo de cada sala, por turno, como no documento. */
function conteudos(mapa: m.MapaDoSemestre) {
  return Object.fromEntries(
    mapa.blocos.flatMap((b) => b.andares.flatMap((a) => a.linhas.map((l) => [l.sala.codigo, l.celulas.map((c) => c.conteudo)]))),
  )
}

function celula(mapa: m.MapaDoSemestre, codigo: string, turno: string) {
  const linha = mapa.blocos.flatMap((b) => b.andares.flatMap((a) => a.linhas)).find((l) => l.sala.codigo === codigo)
  return linha?.celulas.find((c) => c.turno.nome === turno)
}

/** O mapa do 2026.1 na tela Mapa de salas do protótipo: manhã, tarde e noite de cada sala ativa. */
const MAPA_DO_PROTOTIPO: Record<string, string[]> = {
  "BEDI-T-06": ["livre", "EDIFICAÇÕES", "livre"],
  "BEDI-1-02": ["livre", "livre", "Pré-vestibular comunitário"],
  "BELE-T-04": ["livre", "livre", "Curso de extensão em instalações elétricas"],
  "BELE-1-02": ["ELETROTÉCNICA", "livre", "livre"],
  "BINF-T-02": ["livre", "922C", "1º P de Sistemas de Informação"],
  "BINF-1-02": ["laboratório", "laboratório", "laboratório"],
  "BINF-1-03": ["laboratório", "laboratório", "laboratório"],
  "BINF-1-04": ["laboratório", "laboratório", "laboratório"],
  "BINF-1-05": ["livre", "livre", "3º P de Sistemas de Informação"],
  "BINF-1-07": ["livre", "Projeto de extensão em robótica", "livre"],
  "BPRI-T-05": ["Núcleo de Estudos Afro-Brasileiros e Indígenas", "livre", "Ensaios do coral do campus"],
  "BPRI-1-03": ["livre", "921C", "1º P de Letras"],
  "BPRI-1-04": ["211C", "221C", "3º P de Letras"],
  "BPRI-1-07": ["livre", "421C", "2º P de Matemática"],
  "BPRI-1-11": ["livre", "livre", "5º P de Letras"],
  "BPRI-1-17": ["livre", "livre", "livre"],
  "BPRI-1-21": ["Sala de projetos e monitoria", "Sala de projetos e monitoria", "livre"],
  "BPRI-1-24": ["912C", "livre", "livre"],
  "BPRI-2-05": ["livre", "livre", "8º P de Letras"],
  "BPRI-2-11": ["411C", "livre", "5º P de Gestão de Turismo"],
  "BPRI-2-17": ["livre", "livre", "3º P de Engenharia Civil"],
  "BPRI-2-20": ["livre", "livre", "MATEMÁTICA"],
  "BQUI-1-08": ["livre", "livre", "livre"],
  "BQUI-1-13": ["livre", "721C", "livre"],
  "BQUI-2-04": ["711C", "livre", "livre"],
}

describe("mapa do semestre (UC40; RF006, RF062, RF063)", () => {
  it("shows each active room by block and floor with the class, the fixed use or the assigned course, as the prototype", async () => {
    const mapa = await emTransacao(async (db) => mapaDoSemestre(await contextoDe(db, "marina.costa"), { semestreId: await idDe(db, "semestre", "2026.1") }))
    expect(conteudos(mapa)).toEqual(MAPA_DO_PROTOTIPO)
    expect(mapa.titulo).toBe("SALAS - TURMAS - 2026.1/2026.2")
    expect(mapa.turnos.map((t) => t.nome)).toEqual(["Manhã", "Tarde", "Noite"])
    // Por bloco e andar, com o térreo primeiro; a sala desativada sem uso fica de fora.
    expect(mapa.blocos.map((b) => b.bloco.sigla)).toEqual(["BEDI", "BELE", "BINF", "BPRI", "BQUI"])
    expect(mapa.blocos.find((b) => b.bloco.sigla === "BPRI")!.andares.map((a) => a.andar)).toEqual([0, 1, 2])
    expect(conteudos(mapa)["BPRI-T-01"]).toBeUndefined()
    // A turma da célula vem com o curso e a quantidade de alunos considerada; a destinação, com o curso.
    expect(celula(mapa, "BPRI-1-04", "Noite")).toMatchObject({ tipo: "turma", turmas: [{ nome: "3º P de Letras", curso: { sigla: "LET" } }] })
    expect(celula(mapa, "BPRI-2-17", "Noite")!.turmas[0].quantidadeConsiderada).toBe(45)
    expect(celula(mapa, "BPRI-2-20", "Noite")).toMatchObject({ tipo: "destinacao", destinacao: { curso: { sigla: "MAT" } } })
    // A turma tira a destinação da célula: a BPRI-1-03 está destinada a Letras à noite e tem o 1º P.
    expect(celula(mapa, "BPRI-1-03", "Noite")).toMatchObject({ tipo: "turma", destinacao: { curso: { sigla: "LET" } } })
  })

  it("marks the rooms without capacity (RF006, RN10)", async () => {
    const mapa = await emTransacao(async (db) => mapaDoSemestre(await contextoDe(db, "marina.costa"), { semestreId: await idDe(db, "semestre", "2026.1") }))
    const linhas = mapa.blocos.flatMap((b) => b.andares.flatMap((a) => a.linhas))
    expect(linhas.find((l) => l.sala.codigo === "BPRI-1-03")!.sala.capacidade).toBeNull()
    expect(linhas.find((l) => l.sala.codigo === "BPRI-1-04")!.sala.capacidade).toBeGreaterThan(0)
    // Sem capacidade, não se sabe se a turma passa dela.
    expect(celula(mapa, "BPRI-2-17", "Noite")!.turmas[0].acimaDaCapacidade).toBe(false)
  })

  it("lists the classes without a room of reference, but not the re-offers", async () => {
    const mapa = await emTransacao(async (db) => mapaDoSemestre(await contextoDe(db, "marina.costa"), { semestreId: await idDe(db, "semestre", "2026.1") }))
    expect(mapa.turmasSemSala.map((t) => t.nome)).toEqual(["1º P de Gestão de Turismo", "911C", "913C"])
    expect(mapa.turmasSemSala[1]).toMatchObject({ curso: { sigla: "DS" }, turno: { nome: "Manhã" } })
  })

  it("flags the class above the capacity of its room", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const antes = celula(await mapaDoSemestre(ctx, { semestreId }), "BPRI-1-24", "Manhã")!
      expect(antes.turmas[0]).toMatchObject({ nome: "912C", acimaDaCapacidade: false })
      await registrarEstimativa(ctx, { modo: "direta", turmaId: antes.turmas[0].id, alunos: 80 })
      expect(celula(await mapaDoSemestre(ctx, { semestreId }), "BPRI-1-24", "Manhã")!.turmas[0]).toMatchObject({
        quantidadeConsiderada: 80,
        acimaDaCapacidade: true,
      })
    })
  })

  it("filters by block, course and shift, like the export (RF064)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const quimica = await mapaDoSemestre(ctx, { semestreId, blocoId: await idDe(db, "bloco", "BQUI") })
      expect(Object.keys(conteudos(quimica))).toEqual(["BQUI-1-08", "BQUI-1-13", "BQUI-2-04"])

      const noite = await mapaDoSemestre(ctx, { semestreId, turnoId: 3 })
      expect(noite.turnos).toEqual([{ id: 3, nome: "Noite" }])
      expect(conteudos(noite)["BPRI-1-04"]).toEqual(["3º P de Letras"])
      expect(noite.turmasSemSala.map((t) => t.nome)).toEqual(["1º P de Gestão de Turismo"])

      const letras = await mapaDoSemestre(ctx, { semestreId, cursoId: await idDe(db, "curso", "LET") })
      expect(Object.keys(conteudos(letras))).toEqual(["BPRI-1-03", "BPRI-1-04", "BPRI-1-11", "BPRI-2-05"])
      const turismo = await mapaDoSemestre(ctx, { semestreId, cursoId: await idDe(db, "curso", "TUR") })
      expect(turismo.turmasSemSala.map((t) => t.nome)).toEqual(["1º P de Gestão de Turismo"])

      await recusa(mapaDoSemestre(ctx, { semestreId, turnoId: 9 }), "nao_encontrado")
    })
  })

  it("is the map of today, inside the semester (RN23)", async () => {
    expect(diaDoMapa({ inicio: "2026-08-03", fim: "2026-12-18" }, "2026-11-22")).toBe("2026-11-22")
    expect(diaDoMapa({ inicio: "2026-08-03", fim: "2026-12-18" }, "2026-07-01")).toBe("2026-08-03")
    expect(diaDoMapa({ inicio: "2026-02-09", fim: "2026-07-10" }, "2026-11-22")).toBe("2026-07-10")
    const mapa = await emTransacao(async (db) => mapaDoSemestre(await contextoDe(db, "marina.costa"), { semestreId: await idDe(db, "semestre", "2026.1") }))
    expect(mapa.data).toBe(hoje() > "2026-07-10" ? "2026-07-10" : hoje())
  })

  it("puts a room change from a date in the map on that date (RN23)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "931C" })
      await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", "BPRI-1-17"), confirmarCapacidade: true })
      expect(celula(await mapaDoSemestre(ctx, { semestreId }), "BPRI-1-17", "Manhã")!.conteudo).toBe("931C")

      // A troca vale a partir do último dia do semestre: até lá, o mapa mostra a sala antiga.
      const mapa = await mapaDoSemestre(ctx, { semestreId })
      await trocarSalaAPartirDe(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", "BQUI-1-08"), aPartirDe: "2026-12-18", confirmarCapacidade: true })
      const depois = await mapaDoSemestre(ctx, { semestreId })
      if (mapa.data < "2026-12-18") {
        expect(celula(depois, "BPRI-1-17", "Manhã")!.conteudo).toBe("931C")
        expect(celula(depois, "BQUI-1-08", "Manhã")!.conteudo).toBe("livre")
      } else {
        expect(celula(depois, "BQUI-1-08", "Manhã")!.conteudo).toBe("931C")
      }
    })
  })

  it("RF005: refuses to deactivate a room with a use in the semester, and the deactivated room leaves the map", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const salaId = await idDe(db, "sala", "BPRI-1-17")
      const uso = await registrarUsoFixo(ctx, { semestreId, salaId, turnoId: 2, atividade: "Monitoria de Física" })
      // O uso não some sem aviso: a desativação é recusada com o uso que impede (RN11).
      const erro = await recusa(desativarSala(ctx, { id: salaId }), "regra")
      expect(erro.message).toBe(
        "A BPRI-1-17 tem um uso daqui para a frente: uso fixo não letivo Monitoria de Física (tarde, 2026.2). Mova ou retire esse uso antes de desativar.",
      )
      expect(conteudos(await mapaDoSemestre(ctx, { semestreId }))["BPRI-1-17"]).toEqual(["livre", "Monitoria de Física", "livre"])

      await removerUsoFixo(ctx, { id: uso.id })
      await desativarSala(ctx, { id: salaId })
      await desativarSala(ctx, { id: await idDe(db, "sala", "BQUI-1-08") })
      const mapa = conteudos(await mapaDoSemestre(ctx, { semestreId }))
      expect(mapa["BPRI-1-17"]).toBeUndefined()
      expect(mapa["BQUI-1-08"]).toBeUndefined()
    })
  })

  it("RF005: keeps a deactivated room in the map of a closed semester in which it had a use", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      // A BPRI-T-01 já vem desativada na semente. No 2025.2, encerrado, ela teve uma monitoria.
      const salaId = await idDe(db, "sala", "BPRI-T-01")
      const encerrado = await idDe(db, "semestre", "2025.2")
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.insert(schema.usoFixo).values({ semestreId: encerrado, salaId, turnoId: 1, atividade: "Monitoria de Química" }),
      )
      expect(conteudos(await mapaDoSemestre(ctx, { semestreId: encerrado }))["BPRI-T-01"]).toEqual(["Monitoria de Química", "livre", "livre"])
      expect(conteudos(await mapaDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.1") }))["BPRI-T-01"]).toBeUndefined()
    })
  })

  it("is read by whoever can see the map", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      expect((await mapaDoSemestre(ctx, { semestreId })).blocos.length).toBe(5)
      const semAcesso = { ...ctx, permissoes: { ...ctx.permissoes, mapa_de_salas: "sem_acesso" as const } }
      await recusa(mapaDoSemestre(semAcesso, { semestreId }), "sem_permissao")
      await recusa(versoesDoMapa(semAcesso, { semestreId }), "sem_permissao")
      await recusa(mapaDoSemestre(ctx, { semestreId: 9999 }), "nao_encontrado")
    })
  })
})

describe("versões e divulgação do mapa (UC41, UC42; RF065; RN42)", () => {
  it("lists the demo versions, the newest first, without the copy of the map", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const { itens } = await versoesDoMapa(ctx, { semestreId })
      expect(itens.map((v) => [v.numero, v.divulgadaEm.slice(0, 10), v.divulgadaPor.nome, v.vigente])).toEqual([
        [3, "2026-03-02", "Marina Costa", true],
        [2, "2026-02-20", "Marina Costa", false],
        [1, "2026-02-05", "Paulo Henrique Lima", false],
      ])
      // A semente grava as versões sem a cópia: as mudanças delas não se calculam, nem na versão 1.
      expect(itens.map((v) => v.mudancas)).toEqual([null, null, null])
      const mapa = await mapaDoSemestre(ctx, { semestreId })
      expect(mapa).toMatchObject({ situacao: "versao_sem_copia", mudancasDesdeADivulgacao: null, ultimaVersao: { numero: 3 } })
    })
  })

  it("records the next version with the copy of the map, and shows the later changes as since the release", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const v4 = await divulgarMapa(ctx, { semestreId, observacao: "Enviado à D.E e às coordenações" })
      expect(v4).toMatchObject({ numero: 4, vigente: true, divulgadaPor: { nome: "Marina Costa" }, observacao: "Enviado à D.E e às coordenações", mudancas: null })
      const itens = await db.select().from(schema.versaoMapaItem).where(eq(schema.versaoMapaItem.versaoMapaId, v4.id))
      expect(itens).toHaveLength(Object.keys(MAPA_DO_PROTOTIPO).length * 3)

      let mapa = await mapaDoSemestre(ctx, { semestreId })
      expect(mapa).toMatchObject({ situacao: "igual_a_ultima", mudancasDesdeADivulgacao: [], ultimaVersao: { numero: 4 } })

      await registrarUsoFixo(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), salaId: await idDe(db, "sala", "BQUI-1-08"), turnoId: 1, atividade: "Outro semestre" })
      await registrarUsoFixo(ctx, { semestreId, salaId: await idDe(db, "sala", "BQUI-1-08"), turnoId: 1, atividade: "Monitoria de Química" })
      mapa = await mapaDoSemestre(ctx, { semestreId })
      expect(mapa.situacao).toBe("com_mudancas")
      expect(mapa.mudancasDesdeADivulgacao).toEqual([
        { sala: { id: await idDe(db, "sala", "BQUI-1-08"), codigo: "BQUI-1-08" }, turno: { id: 1, nome: "Manhã" }, antes: "livre", depois: "Monitoria de Química" },
      ])
      expect(celula(mapa, "BQUI-1-08", "Manhã")!.mudou).toBe(true)
      expect(celula(mapa, "BQUI-1-08", "Tarde")!.mudou).toBe(false)
      // Com filtro, as mudanças continuam as do mapa inteiro.
      expect((await mapaDoSemestre(ctx, { semestreId, blocoId: await idDe(db, "bloco", "BPRI") })).mudancasDesdeADivulgacao).toHaveLength(1)

      const v5 = await divulgarMapa(ctx, { semestreId })
      expect(v5).toMatchObject({ numero: 5, observacao: null, mudancas: [{ sala: { codigo: "BQUI-1-08" }, antes: "livre", depois: "Monitoria de Química" }] })
      const { itens: versoes } = await versoesDoMapa(ctx, { semestreId })
      expect(versoes.map((v) => [v.numero, v.vigente])).toEqual([[5, true], [4, false], [3, false], [2, false], [1, false]])
      expect(versoes[0].mudancas).toHaveLength(1)
      expect(versoes[1].mudancas).toBeNull()
    })
  })

  it("refuses to release a map equal to the last version (RN42)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.1")
      await divulgarMapa(ctx, { semestreId })
      const erro = await recusa(divulgarMapa(ctx, { semestreId }), "regra")
      expect(erro.message).toBe("O mapa está igual à versão 4: não há mudança para divulgar.")
      expect(erro.regra).toBe("RN42")
    })
  })

  it("starts the versions of a semester with the first release, and shows a room change as a change (RF065)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      expect(await mapaDoSemestre(ctx, { semestreId })).toMatchObject({ situacao: "sem_versao", ultimaVersao: null, mudancasDesdeADivulgacao: null })
      const v1 = await divulgarMapa(ctx, { semestreId })
      expect(v1).toMatchObject({ numero: 1, mudancas: [] })

      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "931C" })
      await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", "BPRI-1-17"), confirmarCapacidade: true })
      const v2 = await divulgarMapa(ctx, { semestreId })
      expect(v2.mudancas).toEqual([
        { sala: { id: await idDe(db, "sala", "BPRI-1-17"), codigo: "BPRI-1-17" }, turno: { id: 1, nome: "Manhã" }, antes: "livre", depois: "931C" },
      ])
    })
  })

  it("does not release the map of a closed semester", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(divulgarMapa(await contextoDe(db, "marina.costa"), { semestreId: await idDe(db, "semestre", "2025.2") }), "regra"),
    )
    expect(erro.message).toBe("O semestre 2025.2 já foi encerrado: o mapa dele não muda mais.")
  })

  it("is released only by whoever can change the map, with the errors by field", async () => {
    await emTransacao(async (db) => {
      const semestreId = await idDe(db, "semestre", "2026.1")
      await recusa(divulgarMapa(await contextoDe(db, "joana.prado"), { semestreId }), "sem_permissao")
      const ctx = await contextoDe(db, "marina.costa")
      const erro = await recusa(divulgarMapa(ctx, { semestreId: 0, observacao: "x".repeat(501) }), "entrada_invalida")
      expect(Object.keys((erro as EntradaInvalida).campos).sort()).toEqual(["observacao", "semestreId"])
      await recusa(divulgarMapa(ctx, { semestreId: 9999 }), "nao_encontrado")
    })
  })

  it("records who released it in the history", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const v4 = await divulgarMapa(ctx, { semestreId: await idDe(db, "semestre", "2026.1") })
      const [registro] = await db
        .select()
        .from(schema.registroHistorico)
        .where(eq(schema.registroHistorico.entidade, "versao_mapa"))
        .then((linhas) => linhas.filter((l) => l.registroId === String(v4.id)))
      expect(registro).toMatchObject({ usuarioId: ctx.usuario.id, acao: "inclusao", detalhe: "Divulgação do mapa de salas do 2026.1" })
    })
  })
})

describe("sala desativada fora das sugestões e do mapa (RF005)", () => {
  // Um dia do 2026.1, semestre de trabalho da semente: as trocas valem dele em diante.
  fixarHoje("2026-05-04")

  it("RF005: the BPRI-1-03, deactivated, is neither in the suggestions nor in the map", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      const turmaId = async (nome: string) =>
        (await db.select({ id: schema.turma.id }).from(schema.turma).where(eq(schema.turma.nome, nome)))[0].id
      const codigos = (s: Awaited<ReturnType<typeof sugestoesDeSala>>) => [...s.sugestoes, ...s.foraDasSugestoes].map((x) => x.sala.codigo)

      // Sala de referência da 921C e do 1º P de Letras, e destinada a Letras à noite: não se desativa.
      expect((await recusa(desativarSala(ctx, { id: salaId }), "regra")).message).toContain("é sala de referência da")
      const outra = await idDe(db, "sala", "BPRI-1-17")
      for (const nome of ["921C", "1º P de Letras"]) {
        await trocarSalaAPartirDe(ctx, { turmaId: await turmaId(nome), salaId: outra, aPartirDe: "2026-05-04", confirmarCapacidade: true })
      }
      // As aulas da sala ficaram até a véspera; o que ainda vale daqui para a frente impede, listado (RN11).
      expect((await recusa(desativarSala(ctx, { id: salaId }), "regra")).message).toBe(
        "A BPRI-1-03 tem 2 usos daqui para a frente: destinação a Letras (noite, 2026.1); reserva de Coordenação de Turismo em 20/05/2026. Mova ou retire esses usos antes de desativar.",
      )
      const [destinacao] = await db.select({ id: schema.destinacao.id }).from(schema.destinacao).where(eq(schema.destinacao.salaId, salaId))
      await removerDestinacao(ctx, { id: destinacao.id })
      const [reserva] = await db
        .select({ id: schema.reserva.id })
        .from(schema.reserva)
        .where(and(eq(schema.reserva.salaId, salaId), eq(schema.reserva.data, "2026-05-20")))
      await cancelarReserva(ctx, { id: reserva.id, motivo: "Sala desativada" })

      const turma = await turmaId("911C")
      expect(codigos(await sugestoesDeSala(ctx, { turmaId: turma }))).toContain("BPRI-1-03")
      expect((await desativarSala(ctx, { id: salaId })).situacao).toBe("desativada")
      expect(codigos(await sugestoesDeSala(ctx, { turmaId: turma }))).not.toContain("BPRI-1-03")
      const mapa = conteudos(await mapaDoSemestre(ctx, { semestreId }))
      expect(mapa["BPRI-1-03"]).toBeUndefined()
      expect(mapa["BPRI-1-17"]).toEqual(["livre", "921C", "1º P de Letras"])
    })
  })
})
