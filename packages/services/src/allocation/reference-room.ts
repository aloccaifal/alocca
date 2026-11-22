/**
 * Sugestões e sala de referência da turma (UC11, UC12, UC13, UC16; RF036 a
 * RF040, RF042 a RF051, RF086, RF087; RN16, RN18 a RN25, RN29 a RN31, RN56).
 *
 * Alocar e trocar são a mesma operação: trocar é alocar a partir de uma data.
 * Antes dela vale a sala antiga, e nada do passado é apagado (RN23). As
 * sugestões e a prévia só leem; a sala é gravada na confirmação, com a sala
 * travada e conferida de novo (RN18, RNF012).
 */
import { capacidadeDasSalas, comAutor, type Executor, quantidadeConsideradaDasTurmas, schema, type Transacao, travarSalas } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, asc, eq, gt, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"

import type { Contexto as ContextoDoServico } from "../context"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import {
  type AulaNoPeriodo,
  avaliarSalas,
  capacidadeDaPrevia,
  conflitosDaAula,
  mensagemDeCapacidade,
  quandoDaAula,
  usosParaAsAulas,
} from "./candidates"
import { lerAulas, lerTurmaDetalhada } from "./classes-read"
import { lerTurma, travarTurma } from "./classes"
import { inicioDasMudancas, lerSemestre, type Semestre, vespera } from "./periods"
import { salasDeReferenciaNoPeriodo } from "./room-use"

type Turma = typeof schema.turma.$inferSelect

/**
 * Uma aula da turma que pode receber a sala de referência, com a sala que ela
 * tem na data. `fim` é a véspera do ajuste, encaixe ou laboratório que começa
 * depois: a sala de referência para ali, sem se sobrepor a ele.
 */
interface AulaDaTurmaNoPeriodo {
  resumo: c.AulaResumida
  periodo: AulaNoPeriodo
  alocacao: { salaId: number; codigo: string; origem: c.OrigemDaSala } | null
  fim: string | null
}

/**
 * As aulas da turma que valem a partir de `desde` e usam a sala de referência:
 * no turno da turma, fora as de laboratório e as de disciplina fora da sala (RN32).
 */
async function aulasDaTurma(db: Executor, turma: Turma, semestre: Semestre, desde: string): Promise<AulaDaTurmaNoPeriodo[]> {
  const { aula, disciplinaTurma, disciplina, alocacao, sala } = schema
  const linhas = await db
    .select({ aula, disciplina: disciplina.nome })
    .from(aula)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .where(and(eq(disciplinaTurma.turmaId, turma.id), or(isNull(aula.vigenteAte), gte(aula.vigenteAte, desde))))
  const lidas = await lerAulas(db, linhas.map((l) => l.aula), semestre.fim)
  const [turno] = await db.select().from(schema.turno).where(eq(schema.turno.id, turma.turnoId))

  const resultado: AulaDaTurmaNoPeriodo[] = []
  for (const { aula: linha, disciplina: nome } of linhas) {
    const lida = lidas.get(linha.id)!
    if (lida.faixas.some((f) => f.turno !== turno.nome)) continue
    const de = linha.vigenteDesde > desde ? linha.vigenteDesde : desde
    const [atual] = await db
      .select({ salaId: alocacao.salaId, codigo: sala.codigo, origem: alocacao.origem })
      .from(alocacao)
      .innerJoin(sala, eq(sala.id, alocacao.salaId))
      .where(and(eq(alocacao.aulaId, linha.id), lte(alocacao.vigenteDesde, de), or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, de))))
    // Laboratório e disciplina fora da sala não usam a sala de referência (RN32): sem sala
    // própria, ficam de fora; com laboratório ou ajuste, aparecem entre as que continuam.
    if (lida.foraDaSala && !atual) continue
    const [protegida] = await db
      .select({ de: alocacao.vigenteDesde })
      .from(alocacao)
      .where(and(eq(alocacao.aulaId, linha.id), ne(alocacao.origem, "sala_referencia"), gt(alocacao.vigenteDesde, de)))
      .orderBy(asc(alocacao.vigenteDesde))
      .limit(1)
    const fim = protegida ? vespera(protegida.de) : null
    const ate = linha.vigenteAte ?? semestre.fim
    resultado.push({
      resumo: { id: linha.id, disciplina: nome, quando: quandoDaAula(lida) },
      periodo: { id: linha.id, diaSemana: linha.diaSemana, faixaIds: lida.faixas.map((f) => f.id), de, ate: fim && fim < ate ? fim : ate },
      alocacao: atual ?? null,
      fim,
    })
  }
  return resultado.sort((a, b) => a.periodo.diaSemana - b.periodo.diaSemana || a.resumo.quando.localeCompare(b.resumo.quando))
}

/** A turma de mesmo nome no 2º semestre do ano letivo do técnico, se o semestre da turma for o 1º (RN22). */
async function turmaDoAnoLetivo(db: Executor, turma: Turma): Promise<{ turma: Turma; semestre: Semestre } | null> {
  const [curso] = await db.select({ nivel: schema.curso.nivel }).from(schema.curso).where(eq(schema.curso.id, turma.cursoId))
  if (curso.nivel !== "tecnico_integrado") return null
  const [ano] = await db.select().from(schema.anoLetivoTecnico).where(eq(schema.anoLetivoTecnico.primeiroSemestreId, turma.semestreId))
  if (!ano) return null
  const semestre = await lerSemestre(db, ano.segundoSemestreId)
  if (semestre.situacao === "encerrado") return null
  const [par] = await db
    .select()
    .from(schema.turma)
    .where(and(eq(schema.turma.semestreId, semestre.id), sql`lower(${schema.turma.nome}) = lower(${turma.nome})`))
  return par ? { turma: par, semestre } : null
}

export async function lerSala(db: Executor, salaId: number): Promise<c.SalaResumida & { situacao: string; tipo: string }> {
  const [sala] = await db.select().from(schema.sala).where(eq(schema.sala.id, salaId))
  if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  const [cap] = await capacidadeDasSalas(db, [salaId])
  return { id: sala.id, codigo: sala.codigo, capacidade: cap?.capacidade ?? null, situacao: sala.situacao, tipo: sala.tipo }
}

async function quantidadeDaTurma(db: Executor, turmaId: number) {
  const [q] = await quantidadeConsideradaDasTurmas(db, [turmaId])
  return q?.quantidadeConsiderada ?? null
}

/** Separa as aulas: as que recebem a sala, as que ficam sem sala por conflito e as que continuam onde estão. */
async function planejar(db: Executor, turma: Turma, semestre: Semestre, desde: string, sala: c.SalaResumida) {
  const aulas = await aulasDaTurma(db, turma, semestre, desde)
  const mantidas = aulas.filter((a) => a.alocacao && a.alocacao.origem !== "sala_referencia")
  const candidatas = aulas.filter((a) => !a.alocacao || a.alocacao.origem === "sala_referencia")
  const usos = await usosParaAsAulas(db, sala.id, candidatas.map((a) => a.periodo))
  const recebem: AulaDaTurmaNoPeriodo[] = []
  const semSala: (AulaDaTurmaNoPeriodo & { conflitos: c.UsoQueImpede[] })[] = []
  for (const aula of candidatas) {
    const conflitos = conflitosDaAula(usos, aula.periodo)
    if (conflitos.length) semSala.push({ ...aula, conflitos: conflitos.map((u) => ({ data: u.data, tipo: u.tipo })) })
    else recebem.push(aula)
  }
  return { mantidas, recebem, semSala, candidatas }
}

async function montarPrevia(db: Executor, turmaId: number, salaId: number, aPartirDe?: string): Promise<c.PreviaDaSala & { contexto: Contexto }> {
  const turma = await lerTurma(db, turmaId)
  const semestre = await lerSemestre(db, turma.semestreId)
  const desde = inicioDasMudancas(semestre, aPartirDe)
  const sala = await lerSala(db, salaId)
  if (sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada.`)
  // A sala que vale na data, e nas trocas depois dela (RN23): já estando nessa sala o tempo todo, não há o que gravar.
  const vigencias = await salasDeReferenciaNoPeriodo(db, turma.id, { de: desde, ate: semestre.fim })
  const naData = vigencias.find((v) => v.de === desde)
  if (naData && vigencias.every((v) => v.salaId === salaId)) throw new RegraRecusada(`A ${turma.nome} já está na ${sala.codigo}.`)
  const anterior = naData ? await lerSala(db, naData.salaId) : null
  const plano = await planejar(db, turma, semestre, desde, sala)
  const { capacidade, precisaConfirmar } = capacidadeDaPrevia(await quantidadeDaTurma(db, turma.id), sala.capacidade)

  // A turma de mesmo nome no 2º semestre do ano letivo também recebe a sala (RN22): a capacidade vale para ela (RN25).
  const par = await turmaDoAnoLetivo(db, turma)
  const capacidadeDoPar =
    par && par.turma.salaReferenciaId !== salaId ? capacidadeDaPrevia(await quantidadeDaTurma(db, par.turma.id), sala.capacidade) : null
  const avisoDoPar = par && capacidadeDoPar?.precisaConfirmar && sala.capacidade !== null ? mensagemDoPar(par, capacidadeDoPar.capacidade, sala.codigo) : null

  const avisos: string[] = []
  if (avisoDoPar) avisos.push(avisoDoPar)
  if (sala.tipo === "laboratorio") avisos.push(`A ${sala.codigo} é um laboratório.`)
  const [destinacao] = await db
    .select({ cursoId: schema.destinacao.cursoId, curso: schema.curso.nome })
    .from(schema.destinacao)
    .innerJoin(schema.curso, eq(schema.curso.id, schema.destinacao.cursoId))
    .where(and(eq(schema.destinacao.semestreId, semestre.id), eq(schema.destinacao.salaId, salaId), eq(schema.destinacao.turnoId, turma.turnoId)))
  if (destinacao && destinacao.cursoId !== turma.cursoId) avisos.push(`A ${sala.codigo} está destinada a ${destinacao.curso} nesse turno (RN28).`)

  const confirmacao = precisaConfirmar ? mensagemDeCapacidade(capacidade, sala.codigo) : avisoDoPar
  return {
    sala: { id: sala.id, codigo: sala.codigo, capacidade: sala.capacidade },
    salaAnterior: anterior && { id: anterior.id, codigo: anterior.codigo, capacidade: anterior.capacidade },
    desde,
    recebem: plano.recebem.map((a) => a.resumo),
    semSala: plano.semSala.map((a) => ({ ...a.resumo, conflitos: a.conflitos })),
    mantidas: plano.mantidas.map((a) => ({ ...a.resumo, sala: a.alocacao!.codigo, origem: a.alocacao!.origem })),
    capacidade,
    precisaConfirmar: confirmacao !== null,
    avisos,
    tambemEm: par && { turmaId: par.turma.id, turma: par.turma.nome, semestre: par.semestre.codigo },
    contexto: { turma, semestre, desde, sala, confirmacao },
  }
}

/** O aviso de capacidade da turma par (RN22, RN25), que também pede confirmação. */
function mensagemDoPar(par: { turma: Turma; semestre: Semestre }, cap: c.CapacidadeNaPrevia, codigo: string) {
  const quem = `A ${par.turma.nome} do ${par.semestre.codigo} também recebe a ${codigo} (RN22)`
  return cap.quantidade === null
    ? `${quem}, e a quantidade de alunos dela é desconhecida. Confirme para gravar mesmo assim.`
    : `${quem}: são ${cap.quantidade} alunos para ${cap.capacidade} cadeiras. Confirme para gravar acima da capacidade.`
}

/** A prévia sem o contexto interno, que a tela não recebe. */
function paraATela(previa: c.PreviaDaSala & { contexto: Contexto }): c.PreviaDaSala {
  const resto: Partial<typeof previa> = { ...previa }
  delete resto.contexto
  return resto as c.PreviaDaSala
}

interface Contexto {
  turma: Turma
  semestre: Semestre
  desde: string
  sala: c.SalaResumida
  /** A mensagem da confirmação de capacidade (RN25), da turma ou da turma par; nula quando não precisa. */
  confirmacao: string | null
}

/**
 * Encerra, a partir de `desde`, as alocações de sala de referência das aulas: a
 * que ainda não começou sai; a que começou termina na véspera (RN23).
 */
export async function encerrarAlocacoes(tx: Transacao, aulaIds: number[], desde: string, origens: c.OrigemDaSala[]) {
  if (aulaIds.length === 0) return
  const { alocacao } = schema
  const dasAulas = and(inArray(alocacao.aulaId, aulaIds), inArray(alocacao.origem, origens))
  await tx.delete(alocacao).where(and(dasAulas, gte(alocacao.vigenteDesde, desde)))
  await tx
    .update(alocacao)
    .set({ vigenteAte: vespera(desde) })
    .where(and(dasAulas, or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, desde))))
}

/**
 * Grava a vigência da sala de referência a partir de `desde` (RN23): a que
 * ainda não começou sai, a que começou termina na véspera.
 */
async function gravarVigencia(tx: Transacao, turmaId: number, salaId: number, desde: string) {
  const { turmaSalaReferencia: v } = schema
  await tx.delete(v).where(and(eq(v.turmaId, turmaId), gte(v.vigenteDesde, desde)))
  await tx
    .update(v)
    .set({ vigenteAte: vespera(desde) })
    .where(and(eq(v.turmaId, turmaId), or(isNull(v.vigenteAte), gte(v.vigenteAte, desde))))
  await tx.insert(v).values({ turmaId, salaId, vigenteDesde: desde })
}

/**
 * Grava a sala de referência da turma a partir de `desde`: encerra as alocações
 * de sala de referência, cria as novas nas aulas sem conflito, grava a vigência
 * e guarda a sala na turma. A alocação nova para na véspera de um ajuste ou
 * encaixe que começa depois. Roda com as salas travadas, e confere o conflito
 * de novo (RNF012).
 */
export async function gravarSala(tx: Transacao, turma: Turma, semestre: Semestre, desde: string, sala: c.SalaResumida, usuarioId: number) {
  await travarSalas(tx, [sala.id, ...(turma.salaReferenciaId ? [turma.salaReferenciaId] : [])])
  const plano = await planejar(tx, turma, semestre, desde, sala)
  await encerrarAlocacoes(tx, plano.candidatas.map((a) => a.periodo.id), desde, ["sala_referencia"])
  if (plano.recebem.length) {
    await tx.insert(schema.alocacao).values(
      plano.recebem.map((a) => ({
        aulaId: a.periodo.id,
        salaId: sala.id,
        origem: "sala_referencia" as const,
        vigenteDesde: a.periodo.de,
        vigenteAte: a.fim,
        confirmadaPor: usuarioId,
      })),
    )
  }
  await gravarVigencia(tx, turma.id, sala.id, desde)
  await tx.update(schema.turma).set({ salaReferenciaId: sala.id }).where(eq(schema.turma.id, turma.id))
  return plano.semSala.map((a) => a.resumo)
}

async function definir(
  ctx: ContextoDoServico,
  { turmaId, salaId, aPartirDe, confirmarCapacidade }: { turmaId: number; salaId: number; aPartirDe?: string; confirmarCapacidade: boolean },
): Promise<c.SalaGravada> {
  const previa = await montarPrevia(ctx.db, turmaId, salaId, aPartirDe)
  if (previa.contexto.confirmacao && !confirmarCapacidade) throw new RegraRecusada(previa.contexto.confirmacao, { regra: "RN25" })
  const { turma, desde, sala } = previa.contexto
  const detalhe = aPartirDe
    ? `Troca da sala da ${turma.nome} para a ${sala.codigo} a partir de ${desde.split("-").reverse().join("/")}`
    : `Sala de referência da ${turma.nome}: ${sala.codigo}`

  const semSala = await comAutor(
    ctx.db,
    ctx.usuario.id,
    async (tx) => {
      // Com a turma e a sala travadas, a prévia é refeita: a quantidade e a capacidade valem na gravação (RN25).
      await travarTurma(tx, turmaId)
      await travarSalas(tx, [salaId])
      const revista = (await montarPrevia(tx, turmaId, salaId, aPartirDe)).contexto
      if (revista.confirmacao && !confirmarCapacidade) throw new RegraRecusada(revista.confirmacao, { regra: "RN25" })
      const naTurma = await gravarSala(tx, revista.turma, revista.semestre, revista.desde, revista.sala, ctx.usuario.id)
      // No técnico integrado, a sala vale no ano letivo todo (RN22).
      const par = await turmaDoAnoLetivo(tx, revista.turma)
      if (par && par.turma.salaReferenciaId !== salaId) {
        await gravarSala(tx, par.turma, par.semestre, inicioDasMudancas(par.semestre), revista.sala, ctx.usuario.id)
      }
      return naTurma
    },
    { detalhe },
  )
  return { turma: await lerTurmaDetalhada(ctx.db, turmaId), semSala, tambemEm: previa.tambemEm }
}

// ---------------------------------------------------------------------------
// Operações
// ---------------------------------------------------------------------------

/** Sugestões de sala de referência para a turma, na ordem do D.A.A (RN29). Não grava nada (RN18). */
export const sugestoesDeSala = consulta({
  area: "alocacao",
  entrada: c.sugestoesDeSala,
  async executar(ctx, { turmaId, aPartirDe, filtros }): Promise<c.Sugestoes> {
    const turma = await lerTurma(ctx.db, turmaId)
    const semestre = await lerSemestre(ctx.db, turma.semestreId)
    const desde = inicioDasMudancas(semestre, aPartirDe)
    const aulas = (await aulasDaTurma(ctx.db, turma, semestre, desde)).filter(
      (a) => !a.alocacao || a.alocacao.origem === "sala_referencia",
    )
    const [curso] = await ctx.db.select().from(schema.curso).where(eq(schema.curso.id, turma.cursoId))
    const quantidade = await quantidadeDaTurma(ctx.db, turma.id)

    // A disciplina que define o pico, quando passa da estimativa da turma (RF036).
    const [pico] = await ctx.db
      .select({ nome: schema.disciplina.nome, quantidade: schema.disciplinaTurma.quantidadeAlunos })
      .from(schema.disciplinaTurma)
      .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
      .where(eq(schema.disciplinaTurma.turmaId, turma.id))
      .orderBy(sql`${schema.disciplinaTurma.quantidadeAlunos} desc nulls last`)
      .limit(1)
    const picoDefinidoPor = pico?.quantidade && pico.quantidade > (turma.estimativaAlunos ?? 0) ? pico.nome : null

    // A sala da turma de origem e a da mesma turma no outro semestre do ano letivo (RF047).
    const anteriores = new Set<number>()
    if (turma.turmaOrigemId) {
      const [origem] = await ctx.db.select({ sala: schema.turma.salaReferenciaId }).from(schema.turma).where(eq(schema.turma.id, turma.turmaOrigemId))
      if (origem?.sala) anteriores.add(origem.sala)
    }
    const [ano] = await ctx.db.select().from(schema.anoLetivoTecnico).where(eq(schema.anoLetivoTecnico.segundoSemestreId, turma.semestreId))
    if (ano) {
      const [mesma] = await ctx.db
        .select({ sala: schema.turma.salaReferenciaId })
        .from(schema.turma)
        .where(and(eq(schema.turma.semestreId, ano.primeiroSemestreId), sql`lower(${schema.turma.nome}) = lower(${turma.nome})`))
      if (mesma?.sala) anteriores.add(mesma.sala)
    }

    const candidatas = await avaliarSalas(ctx.db, {
      semestreId: semestre.id,
      turnoId: turma.turnoId,
      cursoId: turma.cursoId,
      blocoReferenciaId: curso.blocoReferenciaId,
      quantidade,
      aulas: aulas.map((a) => a.periodo),
      periodo: { de: desde, ate: semestre.fim },
      filtros,
      exceto: turma.salaReferenciaId ? [turma.salaReferenciaId] : [],
      anteriores,
      soConvencionais: true,
      contarPor: "aula",
    })
    return {
      quantidadeConsiderada: quantidade,
      picoDefinidoPor,
      aulasNaSala: aulas.length,
      sugestoes: candidatas.filter((s) => s.impedimentos.length === 0),
      foraDasSugestoes: candidatas.filter((s) => s.impedimentos.length > 0),
    }
  },
})

/** O que a alocação da sala de referência faria, sem gravar (RN18, RNF007). */
export const previaDaAlocacao = consulta({
  area: "alocacao",
  entrada: c.definirSalaDeReferencia.omit({ confirmarCapacidade: true }),
  async executar(ctx, { turmaId, salaId, aPartirDe }): Promise<c.PreviaDaSala> {
    return paraATela(await montarPrevia(ctx.db, turmaId, salaId, aPartirDe))
  },
})

/** O que a troca a partir da data faria, nas duas salas, sem gravar (RF087). */
export const previaDaTroca = consulta({
  area: "alocacao",
  entrada: c.trocarSala.omit({ confirmarCapacidade: true }),
  async executar(ctx, { turmaId, salaId, aPartirDe }): Promise<c.PreviaDaSala> {
    return paraATela(await montarPrevia(ctx.db, turmaId, salaId, aPartirDe))
  },
})

/**
 * Aloca a sala de referência da turma (RF038, RN19). Aula com conflito fica sem
 * sala e vira pendência (RN24); quantidade acima da capacidade, ou desconhecida,
 * pede confirmação (RN25).
 */
export const alocarSalaDeReferencia = alteracao({
  area: "alocacao",
  entrada: c.definirSalaDeReferencia,
  executar: (ctx, entrada) => definir(ctx, entrada),
})

/** Troca a sala de referência a partir de uma data; antes dela, vale a antiga (RF086, RN23). */
export const trocarSalaAPartirDe = alteracao({
  area: "alocacao",
  entrada: c.trocarSala,
  executar: (ctx, entrada) => definir(ctx, entrada),
})
