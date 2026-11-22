/**
 * Usos fixos não letivos e destinações de sala (UC17, UC18; RN31, RN33).
 *
 * O uso fixo ocupa a sala em todas as faixas do turno, o semestre todo (RN33).
 * A destinação reserva a sala a um curso no turno, para a alocação considerar.
 */
import { comAutor, type Executor, schema, type Transacao, travarSalas, type UsoDaSala } from "@aloca/database"
import { alocacao as c, type Lista } from "@aloca/contracts"
import { and, asc, eq } from "drizzle-orm"

import { Conflito, NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { exigirSemestreAberto, lerSemestre } from "./periods"
import { conflitosNoPeriodo } from "./room-use"

async function conferirSalaETurno(db: Executor, salaId: number, turnoId: number) {
  const [sala] = await db.select().from(schema.sala).where(eq(schema.sala.id, salaId))
  if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  if (sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada.`)
  const [turno] = await db.select().from(schema.turno).where(eq(schema.turno.id, turnoId))
  if (!turno) throw new NaoEncontrado("Turno não encontrado.")
  return { sala, turno }
}

/** A sala de referência de uma turma no turno não recebe uso fixo nem destinação. */
async function conferirSalaDeTurma(db: Executor, semestreId: number, salaId: number, turnoId: number, codigo: string) {
  const [turma] = await db
    .select({ nome: schema.turma.nome })
    .from(schema.turma)
    .where(and(eq(schema.turma.semestreId, semestreId), eq(schema.turma.salaReferenciaId, salaId), eq(schema.turma.turnoId, turnoId)))
  if (turma) {
    throw new RegraRecusada(`A ${codigo} é sala de referência da ${turma.nome} nesse turno. Troque a sala de referência da turma antes.`)
  }
}

/**
 * Uso fixo e destinação na mesma sala e turno disputam o lugar: um bloqueia o
 * outro, como na herança do semestre. Roda na transação, com a sala travada.
 */
async function conferirLugarLivre(tx: Transacao, semestreId: number, salaId: number, turnoId: number) {
  const mesmaSalaETurno = (tabela: typeof schema.usoFixo | typeof schema.destinacao) =>
    and(eq(tabela.semestreId, semestreId), eq(tabela.salaId, salaId), eq(tabela.turnoId, turnoId))
  const [uso] = await tx.select({ id: schema.usoFixo.id }).from(schema.usoFixo).where(mesmaSalaETurno(schema.usoFixo))
  if (uso) throw new RegraRecusada("A sala já tem uso fixo não letivo nesse turno do semestre.", { regra: "RN33" })
  const [destinacao] = await tx.select({ id: schema.destinacao.id }).from(schema.destinacao).where(mesmaSalaETurno(schema.destinacao))
  if (destinacao) throw new RegraRecusada("A sala já tem destinação nesse turno do semestre.")
}

export const listarUsosFixos = consulta({
  area: "alocacao",
  entrada: c.doSemestre,
  async executar(ctx, { semestreId }): Promise<Lista<c.UsoFixo>> {
    const { usoFixo, sala, turno } = schema
    const itens = await ctx.db
      .select({ id: usoFixo.id, sala: { id: sala.id, codigo: sala.codigo }, turno: { id: turno.id, nome: turno.nome }, atividade: usoFixo.atividade })
      .from(usoFixo)
      .innerJoin(sala, eq(sala.id, usoFixo.salaId))
      .innerJoin(turno, eq(turno.id, usoFixo.turnoId))
      .where(eq(usoFixo.semestreId, semestreId))
      .orderBy(asc(sala.codigo), asc(turno.ordem))
    return { itens }
  },
})

/**
 * Registra o uso fixo. A sala precisa estar livre em todas as faixas do turno,
 * em todas as datas do semestre (RN31, RN33).
 */
export const registrarUsoFixo = alteracao({
  area: "alocacao",
  entrada: c.registrarUsoFixo,
  async executar(ctx, { semestreId, salaId, turnoId, atividade }): Promise<c.UsoFixo> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    exigirSemestreAberto(semestre)
    const { sala, turno } = await conferirSalaETurno(ctx.db, salaId, turnoId)
    const faixas = await ctx.db
      .select({ id: schema.faixaHorario.id })
      .from(schema.faixaHorario)
      .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))

    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarSalas(tx, [salaId])
      await conferirLugarLivre(tx, semestreId, salaId, turnoId)
      await conferirSalaDeTurma(tx, semestreId, salaId, turnoId, sala.codigo)
      // Junta os usos de todos os dias antes de recusar: a mensagem conta as faixas do semestre inteiro.
      const conflitos: UsoDaSala[] = []
      for (let dia = 1; dia <= 6; dia++) {
        const doDia = await conflitosNoPeriodo(tx, { salaId, diaSemana: dia, faixaIds: faixas.map((f) => f.id), de: semestre.inicio, ate: semestre.fim })
        conflitos.push(...doDia)
      }
      if (conflitos.length) {
        const ocupadas = new Set(conflitos.map((u) => `${u.data}|${u.faixaHorarioId}`)).size
        throw new Conflito(
          `A ${sala.codigo} já tem uso no turno da ${turno.nome.toLowerCase()} em ${ocupadas} ${ocupadas === 1 ? "faixa" : "faixas"} do semestre.`,
          { regra: "RN31", conflitos },
        )
      }
      const [novo] = await tx.insert(schema.usoFixo).values({ semestreId, salaId, turnoId, atividade }).returning({ id: schema.usoFixo.id })
      return novo.id
    })
    return { id, sala: { id: sala.id, codigo: sala.codigo }, turno: { id: turno.id, nome: turno.nome }, atividade }
  },
})

export const removerUsoFixo = alteracao({
  area: "alocacao",
  entrada: c.doRegistro,
  async executar(ctx, { id }): Promise<void> {
    const [uso] = await ctx.db.select().from(schema.usoFixo).where(eq(schema.usoFixo.id, id))
    if (!uso) throw new NaoEncontrado("O uso fixo não existe mais. Atualize a tela.")
    exigirSemestreAberto(await lerSemestre(ctx.db, uso.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.delete(schema.usoFixo).where(eq(schema.usoFixo.id, id)))
  },
})

export const listarDestinacoes = consulta({
  area: "alocacao",
  entrada: c.doSemestre,
  async executar(ctx, { semestreId }): Promise<Lista<c.Destinacao>> {
    const { destinacao, sala, turno, curso } = schema
    const itens = await ctx.db
      .select({
        id: destinacao.id,
        sala: { id: sala.id, codigo: sala.codigo },
        turno: { id: turno.id, nome: turno.nome },
        curso: { id: curso.id, sigla: curso.sigla, nome: curso.nome },
      })
      .from(destinacao)
      .innerJoin(sala, eq(sala.id, destinacao.salaId))
      .innerJoin(turno, eq(turno.id, destinacao.turnoId))
      .innerJoin(curso, eq(curso.id, destinacao.cursoId))
      .where(eq(destinacao.semestreId, semestreId))
      .orderBy(asc(sala.codigo), asc(turno.ordem))
    return { itens }
  },
})

/** Destina a sala a um curso no turno. A sala de referência de uma turma não recebe destinação. */
export const destinarSala = alteracao({
  area: "alocacao",
  entrada: c.destinarSala,
  async executar(ctx, { semestreId, salaId, turnoId, cursoId }): Promise<c.Destinacao> {
    exigirSemestreAberto(await lerSemestre(ctx.db, semestreId))
    const { sala, turno } = await conferirSalaETurno(ctx.db, salaId, turnoId)
    const [curso] = await ctx.db.select().from(schema.curso).where(eq(schema.curso.id, cursoId))
    if (!curso) throw new NaoEncontrado("O curso não está cadastrado. Atualize a tela e tente de novo.")
    if (curso.situacao !== "ativo") throw new RegraRecusada(`O curso ${curso.nome} está desativado.`)
    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      await travarSalas(tx, [salaId])
      await conferirLugarLivre(tx, semestreId, salaId, turnoId)
      await conferirSalaDeTurma(tx, semestreId, salaId, turnoId, sala.codigo)
      const [nova] = await tx.insert(schema.destinacao).values({ semestreId, salaId, turnoId, cursoId }).returning({ id: schema.destinacao.id })
      return nova.id
    })
    return {
      id,
      sala: { id: sala.id, codigo: sala.codigo },
      turno: { id: turno.id, nome: turno.nome },
      curso: { id: curso.id, sigla: curso.sigla, nome: curso.nome },
    }
  },
})

export const removerDestinacao = alteracao({
  area: "alocacao",
  entrada: c.doRegistro,
  async executar(ctx, { id }): Promise<void> {
    const [destinacao] = await ctx.db.select().from(schema.destinacao).where(eq(schema.destinacao.id, id))
    if (!destinacao) throw new NaoEncontrado("A destinação não existe mais. Atualize a tela.")
    exigirSemestreAberto(await lerSemestre(ctx.db, destinacao.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, (tx) => tx.delete(schema.destinacao).where(eq(schema.destinacao.id, id)))
  },
})
