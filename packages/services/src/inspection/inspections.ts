/**
 * Vistoria da sala no semestre (UC24, UC25, UC27; RN09, RN10, RN13, RN50).
 *
 * Cada sala tem uma vistoria por semestre. Ela pode ficar em rascunho; só a
 * concluída muda a capacidade e os defeitos da sala. Concluir de novo corrige a
 * vistoria do semestre, e o histórico guarda o que mudou.
 */
import { capacidadeDasSalas, comAutor, type Executor, schema, type Transacao } from "@aloca/database"
import { type cadastros, type Lista, type ListaPaginada, nada, vistoria as c } from "@aloca/contracts"
import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm"
import type { z } from "zod"

import { emIso, hoje } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { lerSalas } from "../registry/rooms-read"

type Linha = typeof schema.vistoria.$inferSelect
/** A contagem já lida pelo contrato; o rascunho e a conclusão têm os mesmos campos. */
type Contagem = z.output<typeof c.salvarRascunho>

async function montarVistoria(db: Executor, linha: Linha): Promise<c.Vistoria> {
  const { itemVistoriado, itemVistoria } = schema
  const [[sala], [semestre], itens] = await Promise.all([
    db.select({ codigo: schema.sala.codigo }).from(schema.sala).where(eq(schema.sala.id, linha.salaId)),
    db
      .select({ id: schema.semestre.id, codigo: schema.semestre.codigo })
      .from(schema.semestre)
      .where(eq(schema.semestre.id, linha.semestreId)),
    db
      .select({
        itemVistoriaId: itemVistoriado.itemVistoriaId,
        item: itemVistoria.nome,
        totalPresente: itemVistoriado.totalPresente,
        comProblema: itemVistoriado.comProblema,
        naoVerificados: itemVistoriado.naoVerificados,
        emCondicoes: itemVistoriado.emCondicoes,
        problema: itemVistoriado.problema,
      })
      .from(itemVistoriado)
      .innerJoin(itemVistoria, eq(itemVistoria.id, itemVistoriado.itemVistoriaId))
      .where(eq(itemVistoriado.vistoriaId, linha.id))
      .orderBy(asc(itemVistoria.ordem)),
  ])
  return {
    id: linha.id,
    salaId: linha.salaId,
    codigoDaSala: sala.codigo,
    semestre,
    situacao: linha.situacao,
    data: linha.data,
    cadeirasPresentes: linha.cadeirasPresentes,
    cadeirasComProblema: linha.cadeirasComProblema,
    cadeirasNaoVerificadas: linha.cadeirasNaoVerificadas,
    cadeirasEmCondicoes: linha.cadeirasEmCondicoes,
    observacoes: linha.observacoes,
    concluidaEm: emIso(linha.concluidaEm),
    itens: itens.map((i) => ({ ...i, emCondicoes: i.emCondicoes ?? i.totalPresente - i.comProblema - i.naoVerificados })),
  }
}

async function vistoriaDoSemestre(db: Executor, salaId: number, semestreId: number) {
  const [linha] = await db
    .select()
    .from(schema.vistoria)
    .where(and(eq(schema.vistoria.salaId, salaId), eq(schema.vistoria.semestreId, semestreId)))
  return linha
}

async function lerSemestre(db: Executor, id: number) {
  const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.id, id))
  if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
  return semestre
}

/** A sala existe e está ativa, e o semestre existe e não foi encerrado. */
async function conferirSalaESemestre(db: Executor, salaId: number, semestreId: number) {
  const [sala] = await db.select().from(schema.sala).where(eq(schema.sala.id, salaId))
  if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  if (sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada. Reative a sala para vistoriá-la.`)
  const semestre = await lerSemestre(db, semestreId)
  if (semestre.situacao === "encerrado") throw new RegraRecusada(`O semestre ${semestre.codigo} já foi encerrado.`)
  return { sala, semestre }
}

async function conferirItens(db: Executor, itens: { itemVistoriaId: number }[]) {
  if (!itens.length) return
  const ids = itens.map((i) => i.itemVistoriaId)
  const existentes = await db.select({ id: schema.itemVistoria.id }).from(schema.itemVistoria).where(inArray(schema.itemVistoria.id, ids))
  if (existentes.length !== ids.length) {
    throw new RegraRecusada("Um dos itens não está mais no catálogo. Atualize a tela e tente de novo.")
  }
}

/**
 * Grava a contagem como rascunho ou como concluída, trocando os itens contados.
 * O rascunho só sobrescreve uma vistoria que não esteja concluída: a condição
 * vai no próprio `upsert`, então uma conclusão gravada ao mesmo tempo não é
 * desfeita. Nesse caso, nada é gravado e a função devolve `undefined`.
 */
async function gravarContagem(tx: Transacao, v: Contagem, situacao: "rascunho" | "concluida") {
  const valores = {
    salaId: v.salaId,
    semestreId: v.semestreId,
    situacao,
    data: v.data ?? (situacao === "concluida" ? hoje() : null),
    cadeirasPresentes: v.cadeirasPresentes,
    cadeirasComProblema: v.cadeirasComProblema,
    cadeirasNaoVerificadas: v.cadeirasNaoVerificadas,
    observacoes: v.observacoes,
    concluidaEm: situacao === "concluida" ? new Date() : null,
  }
  const [linha] = await tx
    .insert(schema.vistoria)
    .values(valores)
    .onConflictDoUpdate({
      target: [schema.vistoria.salaId, schema.vistoria.semestreId],
      set: valores,
      setWhere: situacao === "rascunho" ? ne(schema.vistoria.situacao, "concluida") : undefined,
    })
    .returning()
  if (!linha) return undefined
  await tx.delete(schema.itemVistoriado).where(eq(schema.itemVistoriado.vistoriaId, linha.id))
  if (v.itens.length) {
    await tx.insert(schema.itemVistoriado).values(v.itens.map((item) => ({ vistoriaId: linha.id, ...item })))
  }
  return linha
}

// ---------------------------------------------------------------------------
// Andamento (UC25)
// ---------------------------------------------------------------------------

/**
 * As salas ativas como o cadastro as mostra, para a vistoria: a lista, o formulário da sala e o
 * formulário impresso. É da área da vistoria: quem a faz pode não consultar os Cadastros (RN45).
 */
export const salasDaVistoria = consulta({
  area: "vistoria",
  entrada: nada,
  async executar(ctx): Promise<Lista<cadastros.SalaDaLista>> {
    return { itens: (await lerSalas(ctx.db)).filter((s) => s.situacao !== "desativada") }
  },
})

export const andamentoDaVistoria = consulta({
  area: "vistoria",
  entrada: c.andamento,
  async executar(ctx, { semestreId, blocoId, grupo, busca }): Promise<c.Andamento> {
    await lerSemestre(ctx.db, semestreId)
    const salas = (await lerSalas(ctx.db)).filter((s) => s.situacao !== "desativada")
    const vistorias = await ctx.db
      .select({ salaId: schema.vistoria.salaId, situacao: schema.vistoria.situacao })
      .from(schema.vistoria)
      .where(eq(schema.vistoria.semestreId, semestreId))
    const situacaoDa = (salaId: number) => vistorias.find((v) => v.salaId === salaId)?.situacao ?? "pendente"

    const noAndamento: c.SalaNoAndamento[] = salas.map((s) => ({
      salaId: s.id,
      codigo: s.codigo,
      bloco: s.bloco.sigla,
      situacao: situacaoDa(s.id),
      capacidade: s.capacidade,
      defeitos: s.defeitos.length,
    }))
    const noGrupo = (s: c.SalaNoAndamento, g: c.Grupo) =>
      g === "rascunho"
        ? s.situacao === "rascunho"
        : g === "pendente"
          ? s.situacao !== "concluida"
          : g === "defeito"
            ? s.defeitos > 0
            : s.capacidade === null

    const porBloco = new Map<string, { ativas: number; feitas: number }>()
    for (const s of noAndamento) {
      const atual = porBloco.get(s.bloco) ?? { ativas: 0, feitas: 0 }
      atual.ativas += 1
      if (s.situacao === "concluida") atual.feitas += 1
      porBloco.set(s.bloco, atual)
    }
    const grupos = Object.fromEntries(c.GRUPOS.map((g) => [g, noAndamento.filter((s) => noGrupo(s, g)).length]))
    const termo = busca?.toUpperCase()
    const blocoSigla = blocoId ? salas.find((s) => s.bloco.id === blocoId)?.bloco.sigla ?? "" : undefined

    return {
      porBloco: [...porBloco.entries()].map(([sigla, n]) => ({ sigla, ...n })).sort((a, b) => a.sigla.localeCompare(b.sigla)),
      grupos: { ...(grupos as Record<c.Grupo, number>), todas: noAndamento.length },
      salas: noAndamento.filter(
        (s) =>
          (blocoSigla === undefined || s.bloco === blocoSigla) &&
          (!termo || s.codigo.includes(termo)) &&
          (!grupo || noGrupo(s, grupo)),
      ),
    }
  },
})

// ---------------------------------------------------------------------------
// Vistoria da sala (UC24, UC27)
// ---------------------------------------------------------------------------

/** O que o formulário precisa para abrir: a vistoria do semestre, a capacidade de hoje e os itens. */
export const formularioDaVistoria = consulta({
  area: "vistoria",
  entrada: c.daSalaNoSemestre,
  async executar(ctx, { salaId, semestreId }): Promise<c.FormularioDaVistoria> {
    const [sala] = await lerSalas(ctx.db, { ids: [salaId] })
    if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
    await lerSemestre(ctx.db, semestreId)
    const linha = await vistoriaDoSemestre(ctx.db, salaId, semestreId)
    const itens = await ctx.db
      .select({
        id: schema.itemVistoria.id,
        nome: schema.itemVistoria.nome,
        noFormulario: schema.itemVistoria.noFormulario,
        ordem: schema.itemVistoria.ordem,
      })
      .from(schema.itemVistoria)
      .where(eq(schema.itemVistoria.noFormulario, true))
      .orderBy(asc(schema.itemVistoria.ordem))
    return { vistoria: linha ? await montarVistoria(ctx.db, linha) : null, capacidadeAtual: sala.capacidade, itens }
  },
})

/** Vistorias concluídas da sala, da mais recente para a mais antiga (UC27). */
export const vistoriasDaSala = consulta({
  area: "vistoria",
  entrada: c.vistoriasDaSala,
  async executar(ctx, { salaId, pagina, porPagina }): Promise<ListaPaginada<c.VistoriaAnterior>> {
    const { vistoria, semestre } = schema
    const onde = and(eq(vistoria.salaId, salaId), eq(vistoria.situacao, "concluida"))
    const [{ total }] = await ctx.db.select({ total: count() }).from(vistoria).where(onde)
    const linhas = await ctx.db
      .select({
        id: vistoria.id,
        semestre: semestre.codigo,
        data: vistoria.data,
        cadeirasEmCondicoes: vistoria.cadeirasEmCondicoes,
      })
      .from(vistoria)
      .innerJoin(semestre, eq(semestre.id, vistoria.semestreId))
      .where(onde)
      .orderBy(desc(vistoria.concluidaEm), desc(vistoria.id))
      .limit(porPagina)
      .offset((pagina - 1) * porPagina)
    const problemas = await contarItensComProblema(ctx.db, linhas.map((l) => l.id))
    return {
      total,
      pagina,
      porPagina,
      itens: linhas.map((l) => ({ ...l, itensComProblema: problemas.get(l.id) ?? 0 })),
    }
  },
})

async function contarItensComProblema(db: Executor, vistoriaIds: number[]) {
  const contagem = new Map<number, number>()
  if (!vistoriaIds.length) return contagem
  const linhas = await db
    .select({ vistoriaId: schema.itemVistoriado.vistoriaId, comProblema: schema.itemVistoriado.comProblema })
    .from(schema.itemVistoriado)
    .where(inArray(schema.itemVistoriado.vistoriaId, vistoriaIds))
  for (const l of linhas) if (l.comProblema > 0) contagem.set(l.vistoriaId, (contagem.get(l.vistoriaId) ?? 0) + 1)
  return contagem
}

export const detalharVistoria = consulta({
  area: "vistoria",
  entrada: c.daVistoria,
  async executar(ctx, { id }): Promise<c.Vistoria> {
    const [linha] = await ctx.db.select().from(schema.vistoria).where(eq(schema.vistoria.id, id))
    if (!linha) throw new NaoEncontrado("Vistoria não encontrada. Atualize a tela e tente de novo.")
    return montarVistoria(ctx.db, linha)
  },
})

/** Salva a contagem sem mudar a capacidade da sala. A vistoria concluída não volta a rascunho. */
export const salvarRascunho = alteracao({
  area: "vistoria",
  entrada: c.salvarRascunho,
  async executar(ctx, dados): Promise<c.Vistoria> {
    const { sala, semestre } = await conferirSalaESemestre(ctx.db, dados.salaId, dados.semestreId)
    await conferirItens(ctx.db, dados.itens)
    const linha = await comAutor(ctx.db, ctx.usuario.id, (tx) => gravarContagem(tx, dados, "rascunho"))
    if (!linha) {
      throw new RegraRecusada(
        `A vistoria da ${sala.codigo} em ${semestre.codigo} já foi concluída. Para corrigir, conclua de novo com as contagens certas.`,
      )
    }
    return montarVistoria(ctx.db, linha)
  },
})

export const descartarRascunho = alteracao({
  area: "vistoria",
  entrada: c.daSalaNoSemestre,
  async executar(ctx, { salaId, semestreId }): Promise<void> {
    // A condição de rascunho vai no próprio delete: uma conclusão gravada ao mesmo tempo não é apagada.
    const apagadas = await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx
        .delete(schema.vistoria)
        .where(
          and(
            eq(schema.vistoria.salaId, salaId),
            eq(schema.vistoria.semestreId, semestreId),
            eq(schema.vistoria.situacao, "rascunho"),
          ),
        )
        .returning({ id: schema.vistoria.id }),
    )
    if (apagadas.length === 0) {
      const [sala] = await ctx.db.select({ codigo: schema.sala.codigo }).from(schema.sala).where(eq(schema.sala.id, salaId))
      throw new RegraRecusada(`A ${sala?.codigo ?? "sala"} não tem rascunho de vistoria neste semestre.`)
    }
  },
})

/**
 * Conclui a vistoria: as cadeiras em condições de uso passam a ser a capacidade
 * da sala (RN09), e os itens com problema, os defeitos (RN13).
 */
export const concluirVistoria = alteracao({
  area: "vistoria",
  entrada: c.concluirVistoria,
  async executar(ctx, dados): Promise<c.VistoriaConcluida> {
    await conferirSalaESemestre(ctx.db, dados.salaId, dados.semestreId)
    await conferirItens(ctx.db, dados.itens)
    const [antes] = await capacidadeDasSalas(ctx.db, [dados.salaId])
    const linha = await comAutor(ctx.db, ctx.usuario.id, async (tx) => (await gravarContagem(tx, dados, "concluida"))!)
    const [depois] = await capacidadeDasSalas(ctx.db, [dados.salaId])
    return {
      vistoria: await montarVistoria(ctx.db, linha),
      capacidadeAntes: antes?.capacidade ?? null,
      capacidadeDepois: depois?.capacidade ?? null,
    }
  },
})
