/**
 * Semestres e ano letivo do técnico (UC01, UC45; RN01 a RN05; decisão 19).
 *
 * - Em preparação: datas e faixas mudam, a herança se aplica.
 * - De trabalho: só um por vez; tornar outro o de trabalho encerra o atual.
 * - Encerrado: só consulta.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { type Lista, nada, semestres as c } from "@aloca/contracts"
import { and, asc, count, eq, gt, lt, ne, or } from "drizzle-orm"

import { emIso } from "../common"
import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"

type Semestre = typeof schema.semestre.$inferSelect

export async function lerSemestre(db: Executor, id: number): Promise<Semestre> {
  const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.id, id))
  if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
  return semestre
}

/** Por que o semestre não pode ser excluído (estados do semestre, "Excluir"). */
async function motivoParaNaoExcluir(db: Executor, s: Semestre): Promise<string | null> {
  if (s.situacao === "de_trabalho") return "É o semestre de trabalho."
  if (s.situacao === "encerrado") return "Semestres encerrados ficam no histórico de vistorias, mapas e indicadores."
  if (s.herancaAplicadaEm) return "A preparação deste semestre já foi confirmada."
  const [[turmas], [reservas], [vistorias]] = await Promise.all([
    db.select({ n: count() }).from(schema.turma).where(eq(schema.turma.semestreId, s.id)),
    db.select({ n: count() }).from(schema.reserva).where(eq(schema.reserva.semestreId, s.id)),
    db
      .select({ n: count() })
      .from(schema.vistoria)
      .where(and(eq(schema.vistoria.semestreId, s.id), eq(schema.vistoria.situacao, "concluida"))),
  ])
  if (turmas.n) return "O semestre já tem turmas."
  if (reservas.n) return "O semestre já tem reservas."
  if (vistorias.n) return "O semestre já tem vistorias concluídas."
  return null
}

async function lerSemestres(db: Executor, id?: number): Promise<c.SemestreDaLista[]> {
  const semestres = await db
    .select()
    .from(schema.semestre)
    .where(id === undefined ? undefined : eq(schema.semestre.id, id))
  const anos = await db.select().from(schema.anoLetivoTecnico)
  const codigoDe = new Map((await db.select({ id: schema.semestre.id, codigo: schema.semestre.codigo }).from(schema.semestre)).map((s) => [s.id, s.codigo]))

  const lista = await Promise.all(
    semestres.map(async (s) => {
      const ano = anos.find((a) => a.primeiroSemestreId === s.id || a.segundoSemestreId === s.id)
      return {
        id: s.id,
        codigo: s.codigo,
        inicio: s.inicio,
        fim: s.fim,
        situacao: s.situacao,
        anoLetivo: ano
          ? {
              id: ano.id,
              nome: `${codigoDe.get(ano.primeiroSemestreId)}/${codigoDe.get(ano.segundoSemestreId)}`,
              outroSemestreId: ano.primeiroSemestreId === s.id ? ano.segundoSemestreId : ano.primeiroSemestreId,
            }
          : null,
        herancaAplicadaEm: emIso(s.herancaAplicadaEm),
        motivoParaNaoExcluir: await motivoParaNaoExcluir(db, s),
      }
    }),
  )
  // O mais novo primeiro, como no protótipo.
  return lista.sort((a, b) => c.indiceDoSemestre(b.codigo) - c.indiceDoSemestre(a.codigo))
}

async function lerSemestreDaLista(db: Executor, id: number) {
  const [semestre] = await lerSemestres(db, id)
  if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
  return semestre
}

/** As datas não coincidem com as de outro semestre e seguem a ordem dos códigos. */
async function conferirDatas(db: Executor, codigo: string, inicio: string, fim: string, exceto?: number) {
  const outros = (await db.select().from(schema.semestre)).filter((s) => s.id !== exceto)
  const choque = outros.find((s) => s.inicio <= fim && s.fim >= inicio)
  if (choque) {
    throw new RegraRecusada(
      `As datas coincidem com o semestre ${choque.codigo} (${choque.inicio} a ${choque.fim}). Ajuste o início ou o término.`,
    )
  }
  const indice = c.indiceDoSemestre(codigo)
  const foraDeOrdem = outros.find((s) => c.indiceDoSemestre(s.codigo) < indice !== s.inicio < inicio)
  if (foraDeOrdem) {
    throw new RegraRecusada(`As datas não seguem a ordem dos semestres: confira em relação ao ${foraDeOrdem.codigo}.`)
  }
}

/** O outro semestre do ano letivo: o anterior ou o seguinte, ainda sem ano letivo. */
async function conferirPar(db: Executor, codigo: string, parId: number) {
  const par = await lerSemestre(db, parId)
  const [jaTem] = await db
    .select({ id: schema.anoLetivoTecnico.id })
    .from(schema.anoLetivoTecnico)
    .where(or(eq(schema.anoLetivoTecnico.primeiroSemestreId, parId), eq(schema.anoLetivoTecnico.segundoSemestreId, parId)))
  if (jaTem || Math.abs(c.indiceDoSemestre(par.codigo) - c.indiceDoSemestre(codigo)) !== 1) {
    throw new RegraRecusada("Escolha o semestre anterior ou o seguinte, ainda sem ano letivo do técnico.")
  }
  return par
}

/** O primeiro semestre do par é o de código menor. */
function ordemDoPar(a: { id: number; codigo: string }, b: { id: number; codigo: string }) {
  return c.indiceDoSemestre(a.codigo) < c.indiceDoSemestre(b.codigo)
    ? { primeiroSemestreId: a.id, segundoSemestreId: b.id }
    : { primeiroSemestreId: b.id, segundoSemestreId: a.id }
}

export const listarSemestres = consulta({
  area: "semestres",
  entrada: nada,
  async executar(ctx): Promise<Lista<c.SemestreDaLista>> {
    return { itens: await lerSemestres(ctx.db) }
  },
})

/**
 * Cria o semestre em preparação. Ele já nasce com as faixas de horário do
 * semestre mais recente antes dele, para a tela de faixas ter o que ajustar.
 */
export const incluirSemestre = alteracao({
  area: "semestres",
  entrada: c.incluirSemestre,
  async executar(ctx, { codigo, inicio, fim, parId }): Promise<c.SemestreDaLista> {
    const [existente] = await ctx.db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
    if (existente) throw new RegraRecusada("Este semestre já está cadastrado.")
    await conferirDatas(ctx.db, codigo, inicio, fim)
    const par = parId ? await conferirPar(ctx.db, codigo, parId) : null

    const anteriores = (await ctx.db.select().from(schema.semestre)).filter(
      (s) => c.indiceDoSemestre(s.codigo) < c.indiceDoSemestre(codigo),
    )
    const modelo = anteriores.sort((a, b) => c.indiceDoSemestre(b.codigo) - c.indiceDoSemestre(a.codigo))[0]

    const id = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const [novo] = await tx.insert(schema.semestre).values({ codigo, inicio, fim }).returning({ id: schema.semestre.id })
      if (par) await tx.insert(schema.anoLetivoTecnico).values(ordemDoPar({ id: novo.id, codigo }, par))
      if (modelo) {
        const faixas = await tx.select().from(schema.faixaHorario).where(eq(schema.faixaHorario.semestreId, modelo.id))
        if (faixas.length) {
          await tx
            .insert(schema.faixaHorario)
            .values(faixas.map((f) => ({ semestreId: novo.id, turnoId: f.turnoId, ordem: f.ordem, inicio: f.inicio, fim: f.fim })))
        }
      }
      return novo.id
    })
    return lerSemestreDaLista(ctx.db, id)
  },
})

/** Muda as datas do semestre em preparação (estados do semestre). */
export const alterarSemestre = alteracao({
  area: "semestres",
  entrada: c.alterarSemestre,
  async executar(ctx, { id, inicio, fim }): Promise<c.SemestreDaLista> {
    const semestre = await lerSemestre(ctx.db, id)
    if (semestre.situacao !== "em_preparacao") {
      throw new RegraRecusada(`As datas do ${semestre.codigo} não mudam: só as do semestre em preparação.`)
    }
    await conferirDatas(ctx.db, semestre.codigo, inicio, fim, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // Trava a linha do semestre antes de conferir os dias sem aula: uma marcação de dia
      // ao mesmo tempo, que trava a mesma linha, espera esta mudança, ou esta a vê gravada.
      await tx.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.id, id)).for("update")
      // Os dias sem aula do semestre continuam dentro das datas dele (RN36).
      const [fora] = await tx
        .select({ data: schema.diaSemAula.data })
        .from(schema.diaSemAula)
        .where(and(eq(schema.diaSemAula.semestreId, id), or(lt(schema.diaSemAula.data, inicio), gt(schema.diaSemAula.data, fim))))
        .orderBy(asc(schema.diaSemAula.data))
        .limit(1)
      if (fora) {
        throw new RegraRecusada(
          `O dia sem aula ${fora.data.split("-").reverse().join("/")} ficaria fora do semestre. Desmarque-o antes de mudar as datas.`,
        )
      }
      // A condição vai no próprio update: se o semestre deixou de estar em preparação, nada muda.
      const alterados = await tx
        .update(schema.semestre)
        .set({ inicio, fim })
        .where(and(eq(schema.semestre.id, id), eq(schema.semestre.situacao, "em_preparacao")))
        .returning({ id: schema.semestre.id })
      if (alterados.length === 0) {
        throw new RegraRecusada(`As datas do ${semestre.codigo} não mudam: só as do semestre em preparação.`)
      }
    })
    return lerSemestreDaLista(ctx.db, id)
  },
})

/**
 * Exclui o semestre em preparação que ainda não tem turmas, reservas nem
 * vistorias concluídas. O ano letivo dele é desfeito, e os rascunhos de
 * vistoria, os usos fixos e as destinações saem junto.
 */
export const excluirSemestre = alteracao({
  area: "semestres",
  entrada: c.doSemestre,
  async executar(ctx, { id }): Promise<void> {
    await lerSemestre(ctx.db, id)
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // A conferência roda na transação, com a linha do semestre travada: uma confirmação
      // da herança ao mesmo tempo espera esta exclusão, ou esta vê a confirmação gravada.
      const [semestre] = await tx.select().from(schema.semestre).where(eq(schema.semestre.id, id)).for("update")
      if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
      const motivo = await motivoParaNaoExcluir(tx, semestre)
      if (motivo) throw new RegraRecusada(motivo)
      const { anoLetivoTecnico, vistoria, usoFixo, destinacao } = schema
      await tx
        .delete(anoLetivoTecnico)
        .where(or(eq(anoLetivoTecnico.primeiroSemestreId, id), eq(anoLetivoTecnico.segundoSemestreId, id)))
      await tx.delete(vistoria).where(eq(vistoria.semestreId, id))
      await tx.delete(usoFixo).where(eq(usoFixo.semestreId, id))
      await tx.delete(destinacao).where(eq(destinacao.semestreId, id))
      await tx.delete(schema.semestre).where(eq(schema.semestre.id, id))
    })
  },
})

/** Forma o ano letivo do técnico com o semestre anterior ou o seguinte (RN02). */
export const formarAnoLetivo = alteracao({
  area: "semestres",
  entrada: c.formarAnoLetivo,
  async executar(ctx, { semestreId, outroSemestreId }): Promise<c.SemestreDaLista> {
    const semestre = (await lerSemestres(ctx.db, semestreId))[0]
    if (!semestre) throw new NaoEncontrado("Semestre não encontrado. Atualize a tela e tente de novo.")
    if (semestre.anoLetivo) throw new RegraRecusada(`O ${semestre.codigo} já está no ano letivo ${semestre.anoLetivo.nome}.`)
    const par = await conferirPar(ctx.db, semestre.codigo, outroSemestreId)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.insert(schema.anoLetivoTecnico).values(ordemDoPar(semestre, par)),
    )
    return lerSemestreDaLista(ctx.db, semestreId)
  },
})

/** Desfaz o ano letivo. Os dois semestres continuam cadastrados. */
export const desfazerAnoLetivo = alteracao({
  area: "semestres",
  entrada: c.doSemestre,
  async executar(ctx, { id }): Promise<c.SemestreDaLista> {
    const semestre = await lerSemestreDaLista(ctx.db, id)
    if (!semestre.anoLetivo) throw new RegraRecusada(`O ${semestre.codigo} não está em um ano letivo.`)
    await comAutor(ctx.db, ctx.usuario.id, (tx) =>
      tx.delete(schema.anoLetivoTecnico).where(eq(schema.anoLetivoTecnico.id, semestre.anoLetivo!.id)),
    )
    return lerSemestreDaLista(ctx.db, id)
  },
})

/**
 * Torna o semestre em preparação o semestre de trabalho. Ele precisa ter
 * faixas de horário nos três turnos. O semestre de trabalho anterior passa a
 * encerrado, na mesma transação (estados do semestre).
 */
export const tornarSemestreDeTrabalho = alteracao({
  area: "semestres",
  entrada: c.doSemestre,
  async executar(ctx, { id }): Promise<c.SemestreDaLista> {
    const semestre = await lerSemestre(ctx.db, id)
    if (semestre.situacao !== "em_preparacao") {
      throw new RegraRecusada(`Só o semestre em preparação vira semestre de trabalho; o ${semestre.codigo} está ${c.ROTULO_DA_SITUACAO[semestre.situacao].toLowerCase()}.`)
    }
    const turnos = await ctx.db.select({ id: schema.turno.id, nome: schema.turno.nome }).from(schema.turno).orderBy(asc(schema.turno.ordem))
    const comFaixa = new Set(
      (
        await ctx.db
          .selectDistinct({ turnoId: schema.faixaHorario.turnoId })
          .from(schema.faixaHorario)
          .where(eq(schema.faixaHorario.semestreId, id))
      ).map((f) => f.turnoId),
    )
    const semFaixa = turnos.filter((t) => !comFaixa.has(t.id)).map((t) => t.nome.toLowerCase())
    if (semFaixa.length) {
      throw new RegraRecusada(`Cadastre as faixas de horário da ${semFaixa.join(" e da ")} antes de tornar o ${semestre.codigo} o semestre de trabalho.`)
    }
    await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // Primeiro encerra o atual: o índice único só admite um semestre de trabalho.
      await tx
        .update(schema.semestre)
        .set({ situacao: "encerrado" })
        .where(and(eq(schema.semestre.situacao, "de_trabalho"), ne(schema.semestre.id, id)))
      // A condição vai no próprio update: se o semestre deixou de estar em preparação, nada muda.
      const tornados = await tx
        .update(schema.semestre)
        .set({ situacao: "de_trabalho" })
        .where(and(eq(schema.semestre.id, id), eq(schema.semestre.situacao, "em_preparacao")))
        .returning({ id: schema.semestre.id })
      if (tornados.length === 0) throw new RegraRecusada(`O ${semestre.codigo} deixou de estar em preparação. Atualize a tela.`)
    })
    return lerSemestreDaLista(ctx.db, id)
  },
})


/**
 * Desfaz o encerramento: o semestre encerrado volta a ser o de trabalho. O de trabalho atual volta a estar
 * em preparação se é mais novo que o reaberto (o caso de quem tornou outro o de trabalho sem querer), ou
 * fica encerrado se é mais antigo. Nada do que os semestres têm muda: só a situação.
 */
export const reabrirSemestre = alteracao({
  area: "semestres",
  entrada: c.doSemestre,
  async executar(ctx, { id }): Promise<c.SemestreDaLista> {
    const semestre = await lerSemestre(ctx.db, id)
    if (semestre.situacao !== "encerrado") {
      throw new RegraRecusada(`Só o semestre encerrado se reabre; o ${semestre.codigo} está ${c.ROTULO_DA_SITUACAO[semestre.situacao].toLowerCase()}.`)
    }
    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        const [atual] = await tx.select().from(schema.semestre).where(eq(schema.semestre.situacao, "de_trabalho")).for("update")
        // Primeiro sai o atual: o índice único só admite um semestre de trabalho.
        if (atual) {
          const volta = c.indiceDoSemestre(atual.codigo) > c.indiceDoSemestre(semestre.codigo) ? "em_preparacao" : "encerrado"
          await tx.update(schema.semestre).set({ situacao: volta }).where(eq(schema.semestre.id, atual.id))
        }
        const reabertos = await tx
          .update(schema.semestre)
          .set({ situacao: "de_trabalho" })
          .where(and(eq(schema.semestre.id, id), eq(schema.semestre.situacao, "encerrado")))
          .returning({ id: schema.semestre.id })
        if (reabertos.length === 0) throw new RegraRecusada(`O ${semestre.codigo} deixou de estar encerrado. Atualize a tela.`)
      },
      { detalhe: `Semestre ${semestre.codigo} reaberto` },
    )
    return lerSemestreDaLista(ctx.db, id)
  },
})
