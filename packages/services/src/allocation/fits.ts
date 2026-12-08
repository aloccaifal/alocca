/**
 * Encaixe de aulas sem sala e pendências do semestre (UC15, UC19; RF037, RF051,
 * RF053; RN24, RN25, RN31).
 *
 * O encaixe dá a uma aula a sala livre nas faixas dela, só naquelas faixas,
 * como no contraturno e na reoferta. A sala de uma turma que está fora da sala
 * nessa faixa conta como livre (RN32).
 */
import { capacidadeDasSalas, comAutor, type Executor, quantidadeConsideradaDasAulas, schema, travarSalas } from "@aloca/database"
import { alocacao as c, disponibilidade, type Lista } from "@aloca/contracts"
import { and, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { hoje, somarDias } from "../common"
import { Conflito, NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { emBr, faixasPorExtenso } from "../availability/common"
import { eventualidadesSemOcorrencia } from "../availability/eventualities-read"
import { usosPorExtenso } from "../availability/uses"
import { avaliarSalas, avisosDoCurso, capacidadeDaPrevia, conflitosDaAula, mensagemDeCapacidade, quandoDaAula, usosParaAsAulas } from "./candidates"
import { lerAulas, lerTurmas } from "./classes-read"
import { lerTurma, travarTurma } from "./classes"
import { diaDeReferencia, inicioDasMudancas, lerSemestre, type Semestre } from "./periods"
import { encerrarAlocacoes, lerSala } from "./reference-room"
import { laboratoriosDaAula } from "./room-use"
import { lerDisciplinaDaTurma } from "./subjects"

/** Hoje, dentro das datas do semestre: o dia em que se olha a grade. */
function diaDoSemestre(semestre: Semestre) {
  const dia = hoje()
  return dia < semestre.inicio ? semestre.inicio : dia > semestre.fim ? semestre.fim : dia
}

/** As aulas que ainda valem no semestre, com a disciplina, a turma e o curso. */
async function lerAulasQueValem(db: Executor, semestre: Semestre) {
  const { aula, disciplinaTurma, disciplina, turma, curso } = schema
  const dia = diaDoSemestre(semestre)
  return db
    .select({
      aula,
      disciplina: disciplina.nome,
      turma: { id: turma.id, nome: turma.nome, turnoId: turma.turnoId, salaReferenciaId: turma.salaReferenciaId },
      curso: { sigla: curso.sigla, nome: curso.nome },
    })
    .from(aula)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .innerJoin(curso, eq(curso.id, turma.cursoId))
    .where(and(eq(turma.semestreId, semestre.id), or(isNull(aula.vigenteAte), gte(aula.vigenteAte, dia))))
}

/**
 * As aulas de laboratório que não têm a sala de todos os laboratórios delas: o laboratório do horário
 * ainda sem sala associada em Cadastros (RF029, UC07), ou associado e ocupado nas faixas da aula. Não
 * vão para os encaixes: se resolvem associando o laboratório a uma sala.
 */
export async function lerLaboratoriosSemSala(db: Executor, semestre: Semestre) {
  const linhas = (await lerAulasQueValem(db, semestre)).filter((l) => l.aula.laboratorioNoHorario)
  if (linhas.length === 0) return []
  const lidas = await lerAulas(db, linhas.map((l) => l.aula), semestre.fim)
  const associados = await db
    .select({ id: schema.sala.id, nome: schema.sala.nomeNoHorario, codigo: schema.sala.codigo })
    .from(schema.sala)
    .where(eq(schema.sala.situacao, "ativa"))
  const salaDo = (nome: string) =>
    associados.find((s) => s.nome?.toLowerCase() === nome.toLowerCase()) ?? associados.find((s) => s.codigo === nome.toUpperCase())
  // As salas que cada aula tem no dia de referência dela, como `lerAulas` olha a sala: a aula de uma
  // versão que só começa depois é vista no primeiro dia. Na turma dividida, podem ser duas salas.
  const { alocacao } = schema
  const diaDa = new Map(linhas.map((l) => [l.aula.id, diaDeReferencia(l.aula.vigenteDesde, l.aula.vigenteAte, semestre.fim)]))
  const salasDaAula = new Map<number, Set<number>>()
  for (const al of await db
    .select({ aulaId: alocacao.aulaId, salaId: alocacao.salaId, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
    .from(alocacao)
    .where(inArray(alocacao.aulaId, linhas.map((l) => l.aula.id)))) {
    const dia = diaDa.get(al.aulaId)!
    if (al.de > dia || (al.ate !== null && al.ate < dia)) continue
    salasDaAula.set(al.aulaId, (salasDaAula.get(al.aulaId) ?? new Set()).add(al.salaId))
  }
  return linhas.flatMap((l) => {
    const lida = lidas.get(l.aula.id)!
    if (lida.foraDaSala !== "laboratorio") return []
    const nomes = laboratoriosDaAula(l.aula.laboratorioNoHorario)
    const semAssociacao = nomes.filter((nome) => !salaDo(nome))
    // Cada laboratório associado precisa da sala dele na aula; uma sala só não basta na turma dividida.
    const tem = salasDaAula.get(l.aula.id) ?? new Set<number>()
    const faltaSala = nomes.some((nome) => {
      const sala = salaDo(nome)
      return sala !== undefined && !tem.has(sala.id)
    })
    if (semAssociacao.length === 0 && !faltaSala) return []
    return [
      {
        aula: { id: l.aula.id, disciplina: l.disciplina, quando: quandoDaAula(lida), turno: lida.faixas[0]?.turno ?? null },
        turma: l.turma,
        curso: l.curso,
        semAssociacao,
      },
    ]
  })
}

/** A origem da sala que a pessoa escolheu para a aula, fora a sala de referência da turma (RN25). */
const ROTULO_DA_ESCOLHA: Partial<Record<NonNullable<c.AulaDaTurma["sala"]>["origem"], string>> = {
  ajuste_disciplina: "ajuste por disciplina",
  encaixe: "encaixe",
}

/**
 * As aulas com sala de ajuste por disciplina ou de encaixe cuja quantidade de
 * alunos considerada (RN15) passa das cadeiras da sala (RF037, RF051, RN25).
 * A turma acima da capacidade da sala de referência já é pendência pela turma;
 * a sala do laboratório vem do horário (RN21), não de uma escolha. As aulas da
 * mesma disciplina na mesma sala ajustada são uma pendência só; cada encaixe é
 * uma.
 */
async function lerAulasAcimaDaCapacidade(db: Executor, semestre: Semestre) {
  const linhas = await lerAulasQueValem(db, semestre)
  if (linhas.length === 0) return []
  const lidas = await lerAulas(db, linhas.map((l) => l.aula), semestre.fim)
  const escolhidas = linhas.filter((l) => {
    const origem = lidas.get(l.aula.id)!.sala?.origem
    return origem !== undefined && origem in ROTULO_DA_ESCOLHA
  })
  if (escolhidas.length === 0) return []
  const [quantidades, capacidades] = await Promise.all([
    quantidadeConsideradaDasAulas(db, escolhidas.map((l) => l.aula.id)),
    capacidadeDasSalas(db, [...new Set(escolhidas.map((l) => lidas.get(l.aula.id)!.sala!.id))]),
  ])
  const quantidadeDa = new Map(quantidades.map((q) => [q.aulaId, q.quantidadeConsiderada]))
  const capacidadeDa = new Map(capacidades.map((x) => [x.salaId, x.capacidade]))

  const grupos = new Map<string, { linha: (typeof escolhidas)[number]; lidas: c.AulaDaTurma[]; quantidade: number; capacidade: number }>()
  for (const l of escolhidas) {
    const lida = lidas.get(l.aula.id)!
    const sala = lida.sala!
    const quantidade = quantidadeDa.get(l.aula.id) ?? null
    const capacidade = capacidadeDa.get(sala.id) ?? null
    if (quantidade === null || capacidade === null || quantidade <= capacidade) continue
    const chave = sala.origem === "encaixe" ? `aula:${l.aula.id}` : `${l.aula.disciplinaTurmaId}:${sala.id}`
    const grupo = grupos.get(chave)
    if (grupo) grupo.lidas.push(lida)
    else grupos.set(chave, { linha: l, lidas: [lida], quantidade, capacidade })
  }
  return [...grupos.values()].map(({ linha, lidas: aulas, quantidade, capacidade }) => {
    const ordenadas = aulas.sort((a, b) => a.diaSemana - b.diaSemana || (a.faixas[0]?.ordem ?? 0) - (b.faixas[0]?.ordem ?? 0))
    const sala = ordenadas[0].sala!
    const onde = sala.origem === "encaixe" ? `${linha.disciplina}, ${quandoDaAula(ordenadas[0])}` : linha.disciplina
    return {
      aulaId: ordenadas[0].id,
      turma: linha.turma,
      curso: linha.curso,
      turno: ordenadas[0].faixas[0]?.turno ?? null,
      detalhe: `${onde}: ${quantidade} alunos para ${capacidade} cadeiras na ${sala.codigo} (${ROTULO_DA_ESCOLHA[sala.origem]})`,
    }
  })
}

/** As aulas que valem no semestre e não têm sala, fora as de laboratório e as fora da sala. */
async function lerAulasSemSala(db: Executor, semestre: Semestre, incluirEncaixadas = false): Promise<c.AulaSemSala[]> {
  const { turno } = schema
  const linhas = await lerAulasQueValem(db, semestre)
  if (linhas.length === 0) return []
  const lidas = await lerAulas(db, linhas.map((l) => l.aula), semestre.fim)
  const quantidades = await quantidadeConsideradaDasAulas(db, linhas.map((l) => l.aula.id))
  const turnos = await db.select().from(turno)
  const nomeDoTurno = new Map(turnos.map((t) => [t.id, t.nome]))

  return linhas
    .filter((l) => {
      const lida = lidas.get(l.aula.id)!
      return !lida.foraDaSala && (!lida.sala || (incluirEncaixadas && lida.sala.origem === "encaixe"))
    })
    .map((l) => {
      const lida = lidas.get(l.aula.id)!
      const turnoDaAula = turnos.find((t) => t.nome === lida.faixas[0]?.turno)
      const motivo: c.MotivoSemSala =
        lida.faixas[0]?.turno !== nomeDoTurno.get(l.turma.turnoId)
          ? "contraturno"
          : l.turma.salaReferenciaId
            ? "sala_ocupada"
            : "turma_sem_sala"
      return {
        aula: { id: l.aula.id, disciplina: l.disciplina, quando: quandoDaAula(lida), turnoId: turnoDaAula?.id ?? l.turma.turnoId },
        turma: { id: l.turma.id, nome: l.turma.nome },
        curso: l.curso,
        quantidade: quantidades.find((q) => q.aulaId === l.aula.id)?.quantidadeConsiderada ?? null,
        motivo,
        encaixadaNa: lida.sala?.origem === "encaixe" ? { id: lida.sala.id, codigo: lida.sala.codigo } : null,
      }
    })
    .sort((a, b) => a.turma.nome.localeCompare(b.turma.nome) || a.aula.quando.localeCompare(b.aula.quando))
}

export const aulasSemSala = consulta({
  area: "alocacao",
  entrada: c.aulasSemSala,
  async executar(ctx, { semestreId, incluirEncaixadas }): Promise<Lista<c.AulaSemSala>> {
    return { itens: await lerAulasSemSala(ctx.db, await lerSemestre(ctx.db, semestreId), incluirEncaixadas) }
  },
})

/** A aula, o período dela a partir de `desde` e a quantidade de alunos (RN15). */
async function prepararEncaixe(db: Executor, aulaId: number, aPartirDe?: string) {
  const [linha] = await db.select().from(schema.aula).where(eq(schema.aula.id, aulaId))
  if (!linha) throw new NaoEncontrado("A aula não está mais na turma. Atualize a tela.")
  const dt = await lerDisciplinaDaTurma(db, linha.disciplinaTurmaId)
  const turma = await lerTurma(db, dt.turmaId)
  const semestre = await lerSemestre(db, turma.semestreId)
  const desde = inicioDasMudancas(semestre, aPartirDe)
  const lida = (await lerAulas(db, [linha], semestre.fim)).get(aulaId)!
  const [quantidade] = await quantidadeConsideradaDasAulas(db, [aulaId])
  const periodo = {
    id: aulaId,
    diaSemana: linha.diaSemana,
    faixaIds: lida.faixas.map((f) => f.id),
    de: linha.vigenteDesde > desde ? linha.vigenteDesde : desde,
    ate: linha.vigenteAte ?? semestre.fim,
  }
  if (periodo.de > periodo.ate) throw new RegraRecusada("Essa aula já terminou.")
  const turnoDaAula = (await db.select().from(schema.turno)).find((t) => t.nome === lida.faixas[0]?.turno)
  return { linha, turma, semestre, desde, lida, periodo, quantidade: quantidade?.quantidadeConsiderada ?? null, turnoId: turnoDaAula?.id ?? turma.turnoId }
}

/** Salas livres em todas as faixas da aula, da capacidade mais perto da quantidade (RF053). */
export const salasParaEncaixe = consulta({
  area: "alocacao",
  entrada: c.salasParaEncaixe,
  async executar(ctx, { aulaId, aPartirDe, filtros }): Promise<c.SalasParaEncaixe> {
    const { turma, semestre, lida, periodo, quantidade, turnoId } = await prepararEncaixe(ctx.db, aulaId, aPartirDe)
    const [curso] = await ctx.db.select().from(schema.curso).where(eq(schema.curso.id, turma.cursoId))
    const candidatas = await avaliarSalas(ctx.db, {
      semestreId: semestre.id,
      turnoId,
      cursoId: turma.cursoId,
      blocoReferenciaId: curso.blocoReferenciaId,
      quantidade,
      aulas: [periodo],
      periodo: { de: periodo.de, ate: periodo.ate },
      filtros,
      // Aula que não é de laboratório vai para sala convencional.
      soConvencionais: !lida.laboratorioNoHorario,
      contarPor: "faixa",
    })
    return { quantidade, salas: candidatas.filter((s) => s.impedimentos.length === 0 && s.livres === s.total), avisos: avisosDoCurso(curso) }
  },
})

/**
 * Encaixa a aula na sala, só nas faixas dela. A sala precisa estar livre em
 * todas as datas (RN31); quantidade acima da capacidade pede confirmação (RN25);
 * aula sem laboratório vai para sala convencional, como em `salasParaEncaixe`.
 */
export const encaixarAula = alteracao({
  area: "alocacao",
  entrada: c.encaixarAula,
  async executar(ctx, { aulaId, salaId, aPartirDe, confirmarCapacidade }): Promise<c.AulaGravada> {
    const { turma, semestre } = await prepararEncaixe(ctx.db, aulaId, aPartirDe)
    const sala = await lerSala(ctx.db, salaId)

    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // Com a turma travada, dois encaixes da mesma aula esperam a vez, e a aula é relida
        // como está na gravação. A ordem das travas é a das aulas: a turma, depois a sala.
        await travarTurma(tx, turma.id)
        const { lida, periodo, quantidade } = await prepararEncaixe(tx, aulaId, aPartirDe)
        await travarSalas(tx, [salaId])
        const destino = await lerSala(tx, salaId)
        if (destino.situacao !== "ativa") throw new RegraRecusada(`A ${destino.codigo} está desativada.`)
        if (!lida.laboratorioNoHorario && destino.tipo !== "convencional") {
          throw new RegraRecusada(`A aula não é de laboratório: o encaixe é numa sala convencional, e a ${destino.codigo} não é.`)
        }
        const { capacidade, precisaConfirmar } = capacidadeDaPrevia(quantidade, destino.capacidade)
        if (precisaConfirmar && !confirmarCapacidade) throw new RegraRecusada(mensagemDeCapacidade(capacidade, destino.codigo), { regra: "RN25" })

        // A aula não pode ter outra sala no período: o encaixe é para aula sem sala.
        const [atual] = await tx
          .select({ codigo: schema.sala.codigo })
          .from(schema.alocacao)
          .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
          .where(
            and(
              eq(schema.alocacao.aulaId, aulaId),
              lte(schema.alocacao.vigenteDesde, periodo.ate),
              or(isNull(schema.alocacao.vigenteAte), gte(schema.alocacao.vigenteAte, periodo.de)),
            ),
          )
        if (atual) throw new RegraRecusada(`A aula já tem sala (${atual.codigo}). Solte-a antes de encaixar em outra.`)
        const conflitos = conflitosDaAula(await usosParaAsAulas(tx, salaId, [periodo]), periodo)
        if (conflitos.length) {
          // A recusa diz qual é o uso que já está na sala (RF048).
          const datas = new Set(conflitos.map((u) => u.data)).size
          throw new Conflito(
            `A ${sala.codigo} já tem uso em ${datas} ${datas === 1 ? "data" : "datas"} dessa aula (RN31): ${await usosPorExtenso(tx, conflitos)}. Escolha outra sala.`,
            { regra: "RN31", conflitos },
          )
        }
        await tx.insert(schema.alocacao).values({ aulaId, salaId, origem: "encaixe", vigenteDesde: periodo.de, confirmadaPor: ctx.usuario.id })
      },
      { detalhe: `Encaixe na ${sala.codigo}` },
    )
    const aula = (await lerAulas(ctx.db, [(await ctx.db.select().from(schema.aula).where(eq(schema.aula.id, aulaId)))[0]], semestre.fim)).get(aulaId)!
    return { aula, motivoSemSala: null }
  },
})

/** Solta a aula encaixada a partir da data: ela volta a ficar sem sala. */
export const soltarAula = alteracao({
  area: "alocacao",
  entrada: c.soltarAula,
  async executar(ctx, { aulaId, aPartirDe }): Promise<c.AulaGravada> {
    const { semestre, desde, periodo } = await prepararEncaixe(ctx.db, aulaId, aPartirDe)
    const [encaixe] = await ctx.db
      .select({ id: schema.alocacao.id })
      .from(schema.alocacao)
      .where(
        and(
          eq(schema.alocacao.aulaId, aulaId),
          eq(schema.alocacao.origem, "encaixe"),
          or(isNull(schema.alocacao.vigenteAte), gte(schema.alocacao.vigenteAte, periodo.de)),
        ),
      )
    if (!encaixe) throw new RegraRecusada("A aula não está encaixada.")
    await comAutor(ctx.db, ctx.usuario.id, (tx) => encerrarAlocacoes(tx, [aulaId], desde, ["encaixe"]), { detalhe: "Encaixe desfeito" })
    const aula = (await lerAulas(ctx.db, [(await ctx.db.select().from(schema.aula).where(eq(schema.aula.id, aulaId)))[0]], semestre.fim)).get(aulaId)!
    return { aula, motivoSemSala: null }
  },
})

// ---------------------------------------------------------------------------
// Pendências (UC19)
// ---------------------------------------------------------------------------

const ORDEM_DA_PENDENCIA: Record<c.TipoDePendencia, number> = {
  turma_sem_sala: 0,
  acima_da_capacidade: 1,
  aula_sem_sala: 2,
  laboratorio_sem_sala: 3,
  conflito_nova_versao: 4,
  sem_estimativa: 5,
  eventualidade_sem_ocorrencia: 6,
}

/**
 * Das aulas sem sala, as que uma nova versão do horário alterou e que perderam a sala (RF027). A
 * ligação entre a aula que entrou e a que saiu é refeita como a importação a fez
 * (`ligarAulasDaVersao`): da mesma disciplina da turma, as que entraram com a versão na data e as
 * que saíram na véspera, na ordem do dia e da faixa. Só a aula ligada a uma que tinha sala conta; a
 * que entrou a mais (outra aula da disciplina, como a de contraturno) é aula sem sala comum. No
 * semestre em preparação a anterior é apagada (não chegou a valer), e a aula continua como aula sem sala.
 */
async function alteradasPelaVersao(db: Executor, semSala: { aulaId: number; contraturno: boolean }[]): Promise<Set<number>> {
  const aulaIds = semSala.map((a) => a.aulaId)
  const noContraturno = new Set(semSala.filter((a) => a.contraturno).map((a) => a.aulaId))
  const { aula, alocacao, aulaFaixa, faixaHorario } = schema
  if (!aulaIds.length) return new Set()
  const novas = await db
    .select({ id: aula.id, disciplinaTurmaId: aula.disciplinaTurmaId, versaoHorarioId: aula.versaoHorarioId, vigenteDesde: aula.vigenteDesde })
    .from(aula)
    .where(and(inArray(aula.id, aulaIds), isNotNull(aula.versaoHorarioId)))
  if (!novas.length) return new Set()
  const disciplinas = [...new Set(novas.map((n) => n.disciplinaTurmaId))]
  const colunas = { id: aula.id, disciplinaTurmaId: aula.disciplinaTurmaId, versaoHorarioId: aula.versaoHorarioId, diaSemana: aula.diaSemana, vigenteDesde: aula.vigenteDesde, vigenteAte: aula.vigenteAte }
  const [entraram, sairam] = await Promise.all([
    db
      .select(colunas)
      .from(aula)
      .where(and(inArray(aula.disciplinaTurmaId, disciplinas), isNotNull(aula.versaoHorarioId), inArray(aula.vigenteDesde, [...new Set(novas.map((n) => n.vigenteDesde))]))),
    db
      .select(colunas)
      .from(aula)
      .where(
        and(
          inArray(aula.disciplinaTurmaId, disciplinas),
          isNotNull(aula.versaoHorarioId),
          inArray(aula.vigenteAte, [...new Set(novas.map((n) => somarDias(n.vigenteDesde, -1)))]),
        ),
      ),
  ])
  const ids = [...new Set([...entraram, ...sairam].map((a) => a.id))]
  const primeiraFaixa = new Map<number, number>()
  for (const f of await db.select({ aulaId: aulaFaixa.aulaId, ordem: faixaHorario.ordem }).from(aulaFaixa).innerJoin(faixaHorario, eq(faixaHorario.id, aulaFaixa.faixaHorarioId)).where(inArray(aulaFaixa.aulaId, ids))) {
    primeiraFaixa.set(f.aulaId, Math.min(primeiraFaixa.get(f.aulaId) ?? Infinity, f.ordem))
  }
  const ordem = (a: { id: number; diaSemana: number }) => a.diaSemana * 100 + (primeiraFaixa.get(a.id) ?? 0)
  // As origens da sala que cada aula que saiu tinha no último dia dela.
  const origens = new Map<number, Set<string>>()
  if (sairam.length) {
    for (const al of await db
      .select({ aulaId: alocacao.aulaId, origem: alocacao.origem, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
      .from(alocacao)
      .where(inArray(alocacao.aulaId, sairam.map((a) => a.id)))) {
      const fimDaAula = sairam.find((a) => a.id === al.aulaId)!.vigenteAte!
      if (al.de <= fimDaAula && (al.ate === null || al.ate >= fimDaAula)) origens.set(al.aulaId, new Set([...(origens.get(al.aulaId) ?? []), al.origem]))
    }
  }
  // A importação deu sala à aula quando a mesma transação que incluiu a aula incluiu uma alocação
  // dela. O histórico (RNF013) guarda essa inclusão mesmo depois que a alocação sai, como no encaixe
  // solto desde o primeiro dia da versão, que apaga a linha. As gravações de uma transação têm o mesmo
  // autor e o mesmo `em`, porque o now() do PostgreSQL é o início da transação. O que a aula perdeu
  // depois (um encaixe solto, uma troca) não é conflito com a nova versão. Só a que a importação
  // deixou sem sala é (em_conflito).
  const inclusaoDaAula = alias(schema.registroHistorico, "inclusao_da_aula")
  const inclusaoDaAlocacao = alias(schema.registroHistorico, "inclusao_da_alocacao")
  const comSalaNaVersao = new Set(
    (
      await db
        .selectDistinct({ aulaId: inclusaoDaAula.registroId })
        .from(inclusaoDaAula)
        .innerJoin(
          inclusaoDaAlocacao,
          and(
            eq(inclusaoDaAlocacao.entidade, "alocacao"),
            eq(inclusaoDaAlocacao.acao, "inclusao"),
            eq(inclusaoDaAlocacao.usuarioId, inclusaoDaAula.usuarioId),
            eq(inclusaoDaAlocacao.em, inclusaoDaAula.em),
            sql`${inclusaoDaAlocacao.depois} ->> 'aula_id' = ${inclusaoDaAula.registroId}`,
          ),
        )
        .where(
          and(
            eq(inclusaoDaAula.entidade, "aula"),
            eq(inclusaoDaAula.acao, "inclusao"),
            inArray(inclusaoDaAula.registroId, novas.map((n) => String(n.id))),
          ),
        )
    ).map((l) => Number(l.aulaId)),
  )
  const resultado = new Set<number>()
  for (const n of novas) {
    if (comSalaNaVersao.has(n.id)) continue
    const daVersao = entraram
      .filter((e) => e.disciplinaTurmaId === n.disciplinaTurmaId && e.versaoHorarioId === n.versaoHorarioId && e.vigenteDesde === n.vigenteDesde)
      .sort((a, b) => ordem(a) - ordem(b))
    const queSairam = sairam
      .filter((s) => s.disciplinaTurmaId === n.disciplinaTurmaId && s.versaoHorarioId !== n.versaoHorarioId && s.vigenteAte === somarDias(n.vigenteDesde, -1))
      .sort((a, b) => ordem(a) - ordem(b))
    const anterior = queSairam[daVersao.findIndex((e) => e.id === n.id)]
    const tinha = anterior ? origens.get(anterior.id) : undefined
    if (!tinha) continue
    // No turno da turma, a aula ligada perde a sala que tinha ou a sala da turma. No contraturno, só a
    // sala ajustada ou encaixada que ela herdou entra em disputa, como na importação (em_conflito).
    if (!noContraturno.has(n.id) || tinha.has("ajuste_disciplina") || tinha.has("encaixe")) resultado.add(n.id)
  }
  return resultado
}

/**
 * As pendências do semestre, calculadas a cada leitura: turma sem sala, turma,
 * disciplina ajustada ou aula encaixada acima da capacidade (RF037, RF051,
 * RN25), aula sem sala (RN24), conflito com a nova versão
 * do horário (RF027), turma sem estimativa (RN17) e eventualidade de hoje em
 * diante sem ocorrência na grade (RF122, RN57).
 */
export const pendenciasDoSemestre = consulta({
  area: "alocacao",
  entrada: c.pendencias,
  async executar(ctx, { semestreId }): Promise<Lista<c.Pendencia>> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    const [turmas, semSala, laboratoriosSemSala, acimaDaCapacidade, turnos, cursos, semOcorrencia] = await Promise.all([
      lerTurmas(ctx.db, { semestreId }),
      lerAulasSemSala(ctx.db, semestre),
      lerLaboratoriosSemSala(ctx.db, semestre),
      lerAulasAcimaDaCapacidade(ctx.db, semestre),
      ctx.db.select().from(schema.turno),
      ctx.db.select({ id: schema.curso.id, sigla: schema.curso.sigla, nome: schema.curso.nome }).from(schema.curso),
      eventualidadesSemOcorrencia(ctx.db, semestreId),
    ])
    // Por id, para não varrer as listas a cada turma e a cada aula.
    const cursoPorId = new Map(cursos.map((x) => [x.id, x]))
    const turmaPorId = new Map(turmas.map((t) => [t.id, t]))
    const turnoPorId = new Map(turnos.map((x) => [x.id, x]))
    const semSalaDaTurma = new Map<number, number>()
    for (const a of semSala) {
      if (a.motivo === "turma_sem_sala") semSalaDaTurma.set(a.turma.id, (semSalaDaTurma.get(a.turma.id) ?? 0) + 1)
    }

    const itens: c.Pendencia[] = []
    for (const t of turmas) {
      const base = { turma: { id: t.id, nome: t.nome }, curso: cursoPorId.get(t.curso.id)!, turno: t.turno.nome, aulaId: null, eventualidade: null }
      const daTurma = semSalaDaTurma.get(t.id) ?? 0
      if (daTurma) {
        itens.push({ ...base, tipo: "turma_sem_sala", detalhe: `${daTurma} ${daTurma === 1 ? "aula espera" : "aulas esperam"} a sala de referência` })
      }
      if (t.situacao === "acima_da_capacidade" && t.salaReferencia) {
        itens.push({
          ...base,
          tipo: "acima_da_capacidade",
          detalhe: `${t.quantidadeConsiderada} alunos para ${t.salaReferencia.capacidade} cadeiras na ${t.salaReferencia.codigo}`,
        })
      }
      if (t.quantidadeConsiderada === null) itens.push({ ...base, tipo: "sem_estimativa", detalhe: "Sem estimativa de alunos" })
    }
    // A sala escolhida para a disciplina ou para a aula, que ficou pequena ou foi confirmada assim (RF037, RF051).
    for (const a of acimaDaCapacidade) {
      const turma = turmaPorId.get(a.turma.id)!
      itens.push({
        tipo: "acima_da_capacidade",
        turma: { id: a.turma.id, nome: a.turma.nome },
        curso: { sigla: a.curso.sigla, nome: a.curso.nome },
        turno: a.turno ?? turma.turno.nome,
        detalhe: a.detalhe,
        aulaId: a.aulaId,
        eventualidade: null,
      })
    }
    const aulasSemSala = semSala.filter((x) => x.motivo !== "turma_sem_sala")
    // Conflito com a nova versão é a sala ocupada na nova faixa, como na importação (`em_conflito`).
    const daNovaVersao = await alteradasPelaVersao(
      ctx.db,
      aulasSemSala.map((a) => ({ aulaId: a.aula.id, contraturno: a.motivo === "contraturno" })),
    )
    for (const a of aulasSemSala) {
      const turma = turmaPorId.get(a.turma.id)!
      const conflito = daNovaVersao.has(a.aula.id)
      itens.push({
        tipo: conflito ? "conflito_nova_versao" : "aula_sem_sala",
        turma: a.turma,
        curso: { sigla: a.curso.sigla, nome: a.curso.nome },
        turno: turnoPorId.get(a.aula.turnoId)?.nome ?? turma.turno.nome,
        detalhe: conflito
          ? `${a.aula.disciplina}, ${a.aula.quando} (a sala que a aula tinha não está livre na nova faixa)`
          : `${a.aula.disciplina}, ${a.aula.quando} (${c.ROTULO_DO_MOTIVO_SEM_SALA[a.motivo].toLowerCase()})`,
        aulaId: a.aula.id,
        eventualidade: null,
      })
    }
    // O laboratório do horário sem sala: sem isso, o mapa sairia com a aula sem lugar e sem aviso (UC07).
    for (const a of laboratoriosSemSala) {
      const turma = turmaPorId.get(a.turma.id)!
      const motivo = a.semAssociacao.length
        ? `${a.semAssociacao.join(" e ")} sem sala associada: associe em Cadastros, na sala do laboratório`
        : "a sala do laboratório está ocupada nessas faixas ou ainda não foi dada a esta aula"
      itens.push({
        tipo: "laboratorio_sem_sala",
        turma: { id: a.turma.id, nome: a.turma.nome },
        curso: { sigla: a.curso.sigla, nome: a.curso.nome },
        turno: a.aula.turno ?? turma.turno.nome,
        detalhe: `${a.aula.disciplina}, ${a.aula.quando} (${motivo})`,
        aulaId: a.aula.id,
        eventualidade: null,
      })
    }
    // A mudança no horário tirou a ocorrência: a eventualidade espera ser desfeita ou registrada de novo (RN57).
    for (const e of semOcorrencia) {
      const turma = turmaPorId.get(e.turma.id)!
      const onde = e.disciplina ? `${e.disciplina}, ${faixasPorExtenso(e.faixas)}` : `${e.turno.nome.toLowerCase()} inteira`
      itens.push({
        tipo: "eventualidade_sem_ocorrencia",
        turma: e.turma,
        curso: cursoPorId.get(turma.curso.id)!,
        turno: e.turno.nome,
        detalhe: `${emBr(e.data)} · ${disponibilidade.ROTULO_DO_TIPO_DE_EVENTUALIDADE[e.tipo]}: ${onde} (${e.motivo})`,
        aulaId: null,
        eventualidade: { id: e.id, data: e.data },
      })
    }
    return { itens: itens.sort((x, y) => ORDEM_DA_PENDENCIA[x.tipo] - ORDEM_DA_PENDENCIA[y.tipo] || x.turma.nome.localeCompare(y.turma.nome)) }
  },
})
