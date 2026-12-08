/**
 * Aulas da turma (UC09; RF028; RN19, RN20, RN23, RN24, RN32).
 *
 * A aula nova recebe a sala de referência da turma quando ela está livre;
 * senão, fica sem sala e vira pendência. No semestre de trabalho, mudar ou
 * excluir uma aula que já começou encerra a antiga na véspera e o que passou
 * fica na agenda (RN56).
 */
import { comAutor, type Executor, schema, type Transacao } from "@aloca/database"
import { alocacao as c } from "@aloca/contracts"
import { and, eq, gte, inArray, isNull, lte, ne, or } from "drizzle-orm"

import { NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao } from "../operation"
import { lerAulas } from "./classes-read"
import { lerTurma, travarTurma } from "./classes"
import { inicioDasMudancas, lerSemestre, type Semestre } from "./periods"
import { docentesPropriosDaAula, gravarDocentesDasAulas } from "./lesson-teachers"
import { darSalaAAula, laboratoriosDaAula, type SalaPreferida } from "./room-use"
import { encerrarAulas, lerDisciplinaDaTurma } from "./subjects"

const ROTULO_DO_DIA = c.ROTULO_DO_DIA

/** As faixas existem no semestre e são de um turno só. */
async function conferirFaixas(db: Executor, semestreId: number, faixaIds: number[]) {
  const faixas = await db
    .select({ id: schema.faixaHorario.id, turnoId: schema.faixaHorario.turnoId })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), inArray(schema.faixaHorario.id, faixaIds)))
  if (faixas.length !== faixaIds.length) {
    throw new RegraRecusada("Uma das faixas não é deste semestre. Atualize a tela e tente de novo.")
  }
  if (new Set(faixas.map((f) => f.turnoId)).size > 1) throw new RegraRecusada("As faixas de uma aula são de um turno só.")
}

interface PedidoDeFaixa {
  diaSemana: number
  faixaIds: number[]
  de: string
  ate: string
  /** A aula que está sendo mudada: não conta como choque com ela mesma. */
  exceto?: number
}

/** As aulas da turma nas faixas do dia, no período, cada uma com as faixas do pedido que ela ocupa. */
async function aulasNasFaixas(db: Executor, turmaId: number, pedido: PedidoDeFaixa) {
  const { aula, aulaFaixa, disciplinaTurma, disciplina } = schema
  const linhas = await db
    .select({
      id: aula.id,
      disciplinaTurmaId: aula.disciplinaTurmaId,
      disciplina: disciplina.nome,
      lab: aula.laboratorioNoHorario,
      faixaId: aulaFaixa.faixaHorarioId,
    })
    .from(aula)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
    .where(
      and(
        eq(disciplinaTurma.turmaId, turmaId),
        eq(aula.diaSemana, pedido.diaSemana),
        inArray(aulaFaixa.faixaHorarioId, pedido.faixaIds),
        lte(aula.vigenteDesde, pedido.ate),
        or(isNull(aula.vigenteAte), gte(aula.vigenteAte, pedido.de)),
        pedido.exceto ? ne(aula.id, pedido.exceto) : undefined,
      ),
    )
  const porAula = new Map<number, { id: number; disciplinaTurmaId: number; disciplina: string; lab: string | null; faixas: Set<number> }>()
  for (const { faixaId, ...l } of linhas) {
    const atual = porAula.get(l.id) ?? { ...l, faixas: new Set<number>() }
    atual.faixas.add(faixaId)
    porAula.set(l.id, atual)
  }
  return [...porAula.values()]
}

/** As faixas que a aula mudada já dividia com cada outra aula, num dia: o que pode continuar sem confirmar. */
interface JaDividida {
  diaSemana: number
  /** Pela outra aula, as faixas que as duas já dividiam. */
  faixas: ReadonlyMap<number, ReadonlySet<number>>
}

/**
 * A turma não tem a mesma disciplina duas vezes na faixa, a não ser em laboratórios diferentes, um
 * grupo em cada (RF021). Outra disciplina na mesma faixa, ou a mesma em outro laboratório, só com a
 * turma dividida em grupos: pede a confirmação, a não ser que a aula mudada já dividisse aquelas
 * faixas, naquele dia, com a mesma outra aula (`jaDividida`). Faixa nova dividida pede de novo.
 */
async function conferirChoqueNaTurma(
  db: Executor,
  turmaId: number,
  pedido: PedidoDeFaixa & {
    disciplinaTurmaId: number
    laboratorioNoHorario: string | null
    confirmarTurmaDividida: boolean
    jaDividida?: JaDividida
  },
) {
  const dia = ROTULO_DO_DIA[pedido.diaSemana]
  const choques = await aulasNasFaixas(db, turmaId, pedido)
  const meus = laboratoriosDaAula(pedido.laboratorioNoHorario).map((l) => l.toLowerCase())
  const emOutroLaboratorio = (x: (typeof choques)[number]) => {
    const deles = laboratoriosDaAula(x.lab).map((l) => l.toLowerCase())
    return meus.length > 0 && deles.length > 0 && !deles.some((l) => meus.includes(l))
  }
  const mesma = choques.find((x) => x.disciplinaTurmaId === pedido.disciplinaTurmaId && !emOutroLaboratorio(x))
  if (mesma) throw new RegraRecusada(`A turma já tem aula de ${mesma.disciplina} na ${dia} nessa faixa.`)
  if (pedido.confirmarTurmaDividida) return
  const jaDividia = (x: (typeof choques)[number]) => {
    const dividia = pedido.jaDividida?.diaSemana === pedido.diaSemana ? pedido.jaDividida.faixas.get(x.id) : undefined
    return !!dividia && [...x.faixas].every((f) => dividia.has(f))
  }
  const outra = choques.find((x) => !jaDividia(x))
  if (outra?.disciplinaTurmaId === pedido.disciplinaTurmaId) {
    throw new RegraRecusada(
      `A turma já tem aula de ${outra.disciplina} na ${dia} nessa faixa, em ${outra.lab}. Se a turma é dividida em laboratórios, um grupo em cada, confirme a turma dividida.`,
    )
  }
  if (outra) {
    throw new RegraRecusada(
      `A turma já tem aula de ${outra.disciplina} na ${dia} nessa faixa. Se a turma é dividida em grupos, uma disciplina em cada, confirme a turma dividida.`,
    )
  }
}

/**
 * As faixas que a aula já divide com outras, no período em que ela vale de fato: a aula que terminou
 * antes da outra começar não dividia nada com ela.
 */
async function jaDivididaCom(
  db: Executor,
  turmaId: number,
  atual: { id: number; diaSemana: number; vigenteAte: string | null },
  periodo: { de: string; ate: string },
): Promise<JaDividida> {
  const faixaIds = (await db.select({ id: schema.aulaFaixa.faixaHorarioId }).from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, atual.id))).map((f) => f.id)
  const ate = atual.vigenteAte !== null && atual.vigenteAte < periodo.ate ? atual.vigenteAte : periodo.ate
  if (!faixaIds.length || ate < periodo.de) return { diaSemana: atual.diaSemana, faixas: new Map() }
  const outras = await aulasNasFaixas(db, turmaId, { diaSemana: atual.diaSemana, faixaIds, de: periodo.de, ate, exceto: atual.id })
  return { diaSemana: atual.diaSemana, faixas: new Map(outras.map((x) => [x.id, x.faixas])) }
}

async function lerAula(db: Executor, id: number) {
  const [linha] = await db.select().from(schema.aula).where(eq(schema.aula.id, id))
  if (!linha) throw new NaoEncontrado("A aula não está mais na turma. Atualize a tela.")
  return linha
}

async function aulaGravada(db: Executor, aulaId: number, semestre: Semestre, motivoSemSala: c.MotivoSemSala | null): Promise<c.AulaGravada> {
  const aula = await lerAula(db, aulaId)
  const lida = (await lerAulas(db, [aula], semestre.fim)).get(aulaId)!
  return { aula: lida, motivoSemSala }
}

/** Grava a aula e as faixas, e dá a ela a sala que deve ter. */
export async function gravarAula(
  tx: Transacao,
  dados: {
    disciplinaTurmaId: number
    diaSemana: number
    faixaIds: number[]
    laboratorioNoHorario: string | null
    vigenteDesde: string
    versaoHorarioId?: number | null
  },
  turma: { id: number; turnoId: number },
  semestre: Semestre,
  usuarioId: number,
  preferidas: SalaPreferida[] = [],
) {
  const [nova] = await tx
    .insert(schema.aula)
    .values({
      disciplinaTurmaId: dados.disciplinaTurmaId,
      diaSemana: dados.diaSemana,
      laboratorioNoHorario: dados.laboratorioNoHorario,
      versaoHorarioId: dados.versaoHorarioId ?? null,
      vigenteDesde: dados.vigenteDesde,
    })
    .returning({ id: schema.aula.id })
  await tx.insert(schema.aulaFaixa).values(dados.faixaIds.map((faixaHorarioId) => ({ aulaId: nova.id, faixaHorarioId })))
  const motivo = await darSalaAAula(
    tx,
    { id: nova.id, diaSemana: dados.diaSemana, faixaIds: dados.faixaIds, laboratorioNoHorario: dados.laboratorioNoHorario, turma },
    { de: dados.vigenteDesde, ate: semestre.fim },
    usuarioId,
    preferidas,
  )
  return { id: nova.id, motivo }
}

export const incluirAula = alteracao({
  area: "alocacao",
  entrada: c.incluirAula,
  async executar(ctx, { disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario, aPartirDe, confirmarTurmaDividida }): Promise<c.AulaGravada> {
    const dt = await lerDisciplinaDaTurma(ctx.db, disciplinaTurmaId)
    const turma = await lerTurma(ctx.db, dt.turmaId)
    const semestre = await lerSemestre(ctx.db, turma.semestreId)
    const inicio = inicioDasMudancas(semestre, aPartirDe)
    await conferirFaixas(ctx.db, semestre.id, faixaIds)

    // A resposta sai de dentro da transação: se ler a aula gravada falhar, a aula não fica gravada
    // enquanto quem chamou acha que a gravação falhou (e desfaz o que criou em volta).
    return comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // Com a turma travada, outra aula gravada nela ao mesmo tempo espera e vê esta no choque.
      const atual = await travarTurma(tx, turma.id)
      await conferirChoqueNaTurma(tx, turma.id, {
        diaSemana,
        faixaIds,
        de: inicio,
        ate: semestre.fim,
        disciplinaTurmaId,
        laboratorioNoHorario,
        confirmarTurmaDividida,
      })
      const { id, motivo } = await gravarAula(tx, { disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario, vigenteDesde: inicio }, atual, semestre, ctx.usuario.id)
      return aulaGravada(tx, id, semestre, motivo)
    })
  },
})

/**
 * Muda o dia, as faixas e o laboratório da aula. A sala ajustada ou encaixada continua nos
 * mesmos trechos, se estiver livre nas faixas novas (RN20); nas outras datas, a
 * aula recebe de novo a sala de referência de cada data (RN19, RN23). Com outro
 * laboratório, a aula vai para ele (RN21, RF023), e o ajuste e o encaixe não passam.
 */
export const alterarAula = alteracao({
  area: "alocacao",
  entrada: c.alterarAula,
  async executar(ctx, { id, diaSemana, faixaIds, laboratorioNoHorario, confirmarTurmaDividida }): Promise<c.AulaGravada> {
    const lida = await lerAula(ctx.db, id)
    const dt = await lerDisciplinaDaTurma(ctx.db, lida.disciplinaTurmaId)
    const turma = await lerTurma(ctx.db, dt.turmaId)
    const semestre = await lerSemestre(ctx.db, turma.semestreId)
    const inicio = inicioDasMudancas(semestre)
    await conferirFaixas(ctx.db, semestre.id, faixaIds)

    const resultado = await comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      // Com a turma travada, a aula é relida: duas mudanças nela ao mesmo tempo não gravam duas aulas novas.
      const turmaAtual = await travarTurma(tx, turma.id)
      const atual = await lerAula(tx, id)
      if (atual.vigenteAte !== null && atual.vigenteAte < inicio) throw new RegraRecusada("Essa aula já terminou.")
      const desde = atual.vigenteDesde > inicio ? atual.vigenteDesde : inicio
      const lab = laboratorioNoHorario === undefined ? atual.laboratorioNoHorario : laboratorioNoHorario
      const outroLaboratorio = (lab ?? "") !== (atual.laboratorioNoHorario ?? "")
      const jaDividida = await jaDivididaCom(tx, turma.id, atual, { de: desde, ate: semestre.fim })
      await conferirChoqueNaTurma(tx, turma.id, {
        diaSemana,
        faixaIds,
        de: desde,
        ate: semestre.fim,
        exceto: id,
        disciplinaTurmaId: atual.disciplinaTurmaId,
        laboratorioNoHorario: lab,
        confirmarTurmaDividida,
        jaDividida,
      })

      // Os trechos de ajuste e de encaixe da aula desde a mudança continuam na aula nova, com as
      // mesmas datas, se couberem (RN20); o que vem depois deles, como a volta à sala da turma, também.
      const { alocacao } = schema
      const preferidas = (
        await tx
          .select({ salaId: alocacao.salaId, origem: alocacao.origem, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
          .from(alocacao)
          .where(
            and(
              eq(alocacao.aulaId, id),
              inArray(alocacao.origem, ["ajuste_disciplina", "encaixe"]),
              or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, desde)),
            ),
          )
      ).map((p) => ({ ...p, de: p.de > desde ? p.de : desde }))

      // O grupo da turma dividida continua com o docente dele (RF021).
      const docentes = await docentesPropriosDaAula(tx, id)
      await encerrarAulas(tx, [id], desde)
      const gravada = await gravarAula(
        tx,
        {
          disciplinaTurmaId: atual.disciplinaTurmaId,
          diaSemana,
          faixaIds,
          laboratorioNoHorario: lab,
          vigenteDesde: desde,
          // Alterada à mão, a aula deixa de ser do PDF: a próxima importação não a encerra.
          versaoHorarioId: null,
        },
        turmaAtual,
        semestre,
        ctx.usuario.id,
        // O ajuste e o encaixe eram da sala de antes; no outro laboratório, a aula vai para ele.
        outroLaboratorio ? [] : preferidas,
      )
      await gravarDocentesDasAulas(tx, new Map([[gravada.id, docentes]]))
      return gravada
    })
    return aulaGravada(ctx.db, resultado.id, semestre, resultado.motivo)
  },
})

/**
 * A aula passa a ser de outra disciplina da mesma turma, num só passo: a antiga termina
 * (como em `alterarAula`) e a nova entra no dia e nas faixas dados, manual, com o
 * laboratório da antiga. O choque é conferido sem a antiga; se recusar, nada muda. A sala
 * vem de novo pela regra da aula nova (RN19, RN24): o ajuste e o encaixe eram da
 * disciplina e da aula antigas, e não passam.
 */
export const trocarDisciplinaDaAula = alteracao({
  area: "alocacao",
  entrada: c.trocarDisciplinaDaAula,
  async executar(ctx, { id, disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario, confirmarTurmaDividida }): Promise<c.AulaGravada> {
    const lida = await lerAula(ctx.db, id)
    const origem = await lerDisciplinaDaTurma(ctx.db, lida.disciplinaTurmaId)
    const destino = await lerDisciplinaDaTurma(ctx.db, disciplinaTurmaId)
    if (destino.turmaId !== origem.turmaId) throw new RegraRecusada("A disciplina não é desta turma. Atualize a tela e tente de novo.")
    const turma = await lerTurma(ctx.db, origem.turmaId)
    const semestre = await lerSemestre(ctx.db, turma.semestreId)
    const inicio = inicioDasMudancas(semestre)
    await conferirFaixas(ctx.db, semestre.id, faixaIds)

    return comAutor(ctx.db, ctx.usuario.id, async (tx) => {
      const turmaAtual = await travarTurma(tx, turma.id)
      const atual = await lerAula(tx, id)
      if (atual.vigenteAte !== null && atual.vigenteAte < inicio) throw new RegraRecusada("Essa aula já terminou.")
      const desde = atual.vigenteDesde > inicio ? atual.vigenteDesde : inicio
      // Com outro laboratório na troca, a aula nova vai para ele (RF023).
      const lab = laboratorioNoHorario === undefined ? atual.laboratorioNoHorario : laboratorioNoHorario
      const jaDividida = await jaDivididaCom(tx, turma.id, atual, { de: desde, ate: semestre.fim })
      await conferirChoqueNaTurma(tx, turma.id, {
        diaSemana,
        faixaIds,
        de: desde,
        ate: semestre.fim,
        exceto: id,
        disciplinaTurmaId,
        laboratorioNoHorario: lab,
        confirmarTurmaDividida,
        jaDividida,
      })
      await encerrarAulas(tx, [id], desde)
      const gravada = await gravarAula(
        tx,
        { disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario: lab, vigenteDesde: desde, versaoHorarioId: null },
        turmaAtual,
        semestre,
        ctx.usuario.id,
      )
      // Dentro da transação: se ler falhar, a troca inteira desfaz, e a aula antiga não fica encerrada.
      return aulaGravada(tx, gravada.id, semestre, gravada.motivo)
    })
  },
})

/** Exclui a aula. No semestre de trabalho, a que já começou termina ontem (RN56). */
export const excluirAula = alteracao({
  area: "alocacao",
  entrada: c.daAula,
  async executar(ctx, { id }): Promise<void> {
    const atual = await lerAula(ctx.db, id)
    const dt = await lerDisciplinaDaTurma(ctx.db, atual.disciplinaTurmaId)
    const turma = await lerTurma(ctx.db, dt.turmaId)
    const inicio = inicioDasMudancas(await lerSemestre(ctx.db, turma.semestreId))
    await comAutor(ctx.db, ctx.usuario.id, (tx) => encerrarAulas(tx, [id], inicio))
  },
})

