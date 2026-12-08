/**
 * Importação do horário oficial (RF020, RF026, RF027; RN20, RN43, RN56, RN57).
 *
 * Cada importação é uma versão nova que vale a partir de uma data. A aula do PDF que não mudou
 * continua sendo a mesma linha, com a sala que tinha; a que mudou ou saiu termina na véspera; a que
 * entrou nasce na data e recebe sala como `incluirAula` daria. Aula feita à mão
 * (`versao_horario_id` nulo) não é tocada: a do PDF que bate com ela volta como pendência.
 *
 * A aula alterada é a que entra ligada à que sai, da mesma disciplina da turma, na ordem do dia e
 * da faixa (fluxo F02). Ela herda a sala ajustada ou encaixada da anterior, se estiver livre na nova
 * faixa (RN20); se a sala estiver ocupada, fica sem sala e em conflito (RF027). O laboratório vem
 * do horário novo (RN21).
 *
 * A turma dividida em laboratórios na mesma faixa (RF021) é uma aula por grupo, cada uma com o seu
 * laboratório e o seu docente (`aula_docente`). A mesma disciplina duas vezes na faixa só entra em
 * laboratórios diferentes; no mesmo laboratório, ou sem laboratório numa delas, é choque no PDF.
 *
 * `previaDaNovaVersao` roda a mesma importação numa transação desfeita (RN43): a prévia mostra
 * exatamente o que a gravação faria, com as mudanças, os conflitos e as aulas que não entram.
 */
import { comAutor, schema, type Transacao } from "@aloca/database"
import { disponibilidade, horario } from "@aloca/contracts"
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm"

import { travarTurma } from "../allocation/classes"
import { gravarDocentesDasAulas } from "../allocation/lesson-teachers"
import { gravarAula } from "../allocation/lessons"
import { exigirSemestreAberto, inicioDasMudancas, type Semestre } from "../allocation/periods"
import { juntarLaboratorios, laboratoriosDaAula, type SalaPreferida } from "../allocation/room-use"
import { encerrarAulas } from "../allocation/subjects"
import { emBr, faixasPorExtenso } from "../availability/common"
import { eventualidadesSemOcorrencia } from "../availability/eventualities-read"
import { RegraRecusada } from "../errors"
import { simular } from "../imports/engine"
import { alteracao } from "../operation"
import { chaveDoLaboratorio, groupLessons } from "./grouping"
import {
  classKey,
  className,
  ensureClassSubjects,
  ensureClasses,
  ensureCourses,
  ensureSemester,
  ensureSubjects,
  ensureTeachers,
  ensureTimeSlots,
  type ImportData,
  resolveClassShifts,
  syncTeachers,
} from "./records"

const DAY_TO_NUMBER: Record<string, number> = { Segunda: 1, Terça: 2, Quarta: 3, Quinta: 4, Sexta: 5, Sábado: 6 }
const NUMBER_TO_DAY: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

const dataNaTela = (iso: string) => iso.split("-").reverse().join("/")

/**
 * Identidade da aula entre versões: disciplina da turma, dia, faixas e laboratórios. Os dois
 * laboratórios da turma dividida contam em qualquer ordem e sem diferença de caixa.
 */
function lessonKey(classSubjectId: number, weekday: number, slotIds: number[], lab: string | null) {
  const labs = (juntarLaboratorios(laboratoriosDaAula(lab)) ?? "").toLowerCase()
  return `${classSubjectId}|${weekday}|${[...slotIds].sort((a, b) => a - b).join(",")}|${labs}`
}

/** "1ª e 2ª aula", "1ª, 2ª e 3ª aula". */
function ordensPorExtenso(ordens: number[]) {
  const lista = [...ordens].sort((a, b) => a - b).map((o) => `${o}ª`)
  const texto = lista.length > 1 ? `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}` : lista[0]
  return `${texto} aula`
}

/**
 * Como a aula aparece no antes e no depois: "Segunda, 1ª e 2ª aula da manhã, LAB. 1-02 (40)". O turno
 * entra sempre: a aula que só passa da tarde para a manhã mudaria sem nada mudar no texto.
 */
function descricaoDaAula(weekday: number, ordens: number[], turno: string | null, lab: string | null) {
  return `${NUMBER_TO_DAY[weekday]}, ${ordensPorExtenso(ordens)}${turno ? ` da ${turno.toLowerCase()}` : ""}${lab ? `, ${lab}` : ""}`
}

/**
 * A primeira versão do semestre vale desde o início dele (ou da data pedida): não há o que proteger
 * no passado, porque nada do PDF valeu antes. As seguintes seguem RN56.
 */
async function startDate(tx: Transacao, semestre: Semestre, pedido: string | undefined): Promise<string> {
  const [previous] = await tx
    .select({ id: schema.versaoHorario.id })
    .from(schema.versaoHorario)
    .where(eq(schema.versaoHorario.semestreId, semestre.id))
    .limit(1)
  if (previous) return inicioDasMudancas(semestre, pedido)
  exigirSemestreAberto(semestre)
  const inicio = pedido ?? semestre.inicio
  if (inicio < semestre.inicio) {
    throw new RegraRecusada(`A data fica antes do início do semestre ${semestre.codigo} (${dataNaTela(semestre.inicio)}).`)
  }
  if (inicio > semestre.fim) throw new RegraRecusada(`A data fica depois do fim do semestre ${semestre.codigo}.`)
  return inicio
}

/** Aula que sai nesta versão: a que a entrada não mantém. */
interface AulaQueSai {
  id: number
  turmaId: number
  classSubjectId: number
  weekday: number
  slots: number[]
  lab: string | null
}

/** Aula do PDF que vai ser gravada. */
interface AulaQueEntra {
  classId: number
  classSubjectId: number
  weekday: number
  slotIds: number[]
  lab: string | null
  group: ReturnType<typeof groupLessons>[number]
}

/**
 * Liga cada aula que entra à que sai da mesma disciplina da turma, na ordem do dia e da primeira
 * faixa (fluxo F02). As que sobram de um lado são incluídas; as do outro, removidas.
 */
function ligar(entram: AulaQueEntra[], saem: AulaQueSai[], ordemDa: (faixa: number) => number) {
  const chave = (weekday: number, faixas: number[]) => weekday * 100 + Math.min(...faixas.map(ordemDa))
  const ligadas = new Map<AulaQueEntra, AulaQueSai>()
  const removidas: AulaQueSai[] = []
  const disciplinas = new Set([...entram.map((e) => e.classSubjectId), ...saem.map((s) => s.classSubjectId)])
  for (const d of disciplinas) {
    // Na turma dividida (RF021), os grupos começam na mesma faixa: o laboratório desempata.
    const porLab = (a: string | null, b: string | null) => chaveDoLaboratorio(a).localeCompare(chaveDoLaboratorio(b), "pt-BR")
    const e = entram
      .filter((x) => x.classSubjectId === d)
      .sort((a, b) => chave(a.weekday, a.slotIds) - chave(b.weekday, b.slotIds) || porLab(a.lab, b.lab))
    const s = saem.filter((x) => x.classSubjectId === d).sort((a, b) => chave(a.weekday, a.slots) - chave(b.weekday, b.slots) || porLab(a.lab, b.lab))
    e.forEach((x, i) => {
      if (s[i]) ligadas.set(x, s[i])
    })
    removidas.push(...s.slice(e.length))
  }
  return { ligadas, removidas }
}

/**
 * As salas ajustadas ou encaixadas das aulas que saem, de hoje em diante, para a aula alterada
 * continuar nelas (RN20). Lidas antes de encerrar a aula antiga.
 */
async function salasPreferidas(tx: Transacao, aulaIds: number[], inicio: string) {
  const porAula = new Map<number, SalaPreferida[]>()
  if (!aulaIds.length) return porAula
  const { alocacao } = schema
  const linhas = await tx
    .select({ aulaId: alocacao.aulaId, salaId: alocacao.salaId, origem: alocacao.origem, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
    .from(alocacao)
    .where(
      and(
        inArray(alocacao.aulaId, aulaIds),
        inArray(alocacao.origem, ["ajuste_disciplina", "encaixe"]),
        or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, inicio)),
      ),
    )
  for (const { aulaId, ...p } of linhas) {
    porAula.set(aulaId, [...(porAula.get(aulaId) ?? []), { ...p, de: p.de > inicio ? p.de : inicio }])
  }
  return porAula
}

/** Grava a versão na transação dada. A importação confirma; a prévia desfaz. */
async function aplicarVersao(
  tx: Transacao,
  usuarioId: number,
  data: ImportData & Pick<horario.ImportacaoDoHorario, "arquivo" | "formato" | "valeAPartirDe" | "escopo">,
): Promise<horario.ResultadoDaImportacao> {
  // Uma importação por vez: duas ao mesmo tempo leriam o mesmo conjunto de docentes e
  // gravariam a mistura dos dois PDFs (syncTeachers lê e depois apaga e insere).
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('aloca:importar_horario_oficial'))`)
  const semestre = await ensureSemester(tx, data)
  const inicio = await startDate(tx, semestre, data.valeAPartirDe)
  const semOcorrenciaAntes = new Set((await eventualidadesSemOcorrencia(tx, semestre.id)).map((e) => e.id))

  const shifts = new Map((await tx.select().from(schema.turno)).map((t) => [t.nome, t.id]))
  // O turno de cada turma: a aula no outro turno é contraturno da mesma turma (RN24).
  const dados = { ...data, classShifts: await resolveClassShifts(tx, semestre.id, data) }
  const courses = await ensureCourses(tx, dados)
  const classes = await ensureClasses(tx, semestre.id, courses, shifts, dados)
  const subjects = await ensureSubjects(tx, courses, dados)
  const teachers = await ensureTeachers(tx, dados)
  const classSubjects = await ensureClassSubjects(tx, classes, subjects, dados)
  await syncTeachers(tx, classSubjects, classes, subjects, teachers, dados)
  const timeSlots = await ensureTimeSlots(tx, semestre.id, shifts, dados)
  // O nome de cada turma no banco: a turma que já existia pode ter só o código ("911C").
  const classIds = [...new Set(classes.values())]
  const classNames = new Map(
    classIds.length
      ? (await tx.select({ id: schema.turma.id, nome: schema.turma.nome }).from(schema.turma).where(inArray(schema.turma.id, classIds))).map((t) => [t.id, t.nome])
      : [],
  )

  const [last] = await tx
    .select({ numero: schema.versaoHorario.numero })
    .from(schema.versaoHorario)
    .where(eq(schema.versaoHorario.semestreId, semestre.id))
    .orderBy(desc(schema.versaoHorario.numero))
    .limit(1)
  const [version] = await tx
    .insert(schema.versaoHorario)
    .values({
      semestreId: semestre.id,
      numero: (last?.numero ?? 0) + 1,
      arquivo: data.arquivo,
      formato: data.formato,
      importadaPor: usuarioId,
    })
    .returning()

  // Alcance: o PDF inteiro responde pelo semestre todo; o parcial, só pelas turmas enviadas.
  const scope =
    data.escopo === "completo"
      ? (await tx.select({ id: schema.turma.id }).from(schema.turma).where(eq(schema.turma.semestreId, semestre.id))).map((t) => t.id)
      : [...new Set(classes.values())]
  const locked = new Map<number, Awaited<ReturnType<typeof travarTurma>>>()
  for (const id of [...scope].sort((a, b) => a - b)) locked.set(id, await travarTurma(tx, id))

  const current = scope.length
    ? await tx
        .select({ aula: schema.aula, turmaId: schema.disciplinaTurma.turmaId })
        .from(schema.aula)
        .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
        .where(
          and(
            inArray(schema.disciplinaTurma.turmaId, scope),
            or(isNull(schema.aula.vigenteAte), gte(schema.aula.vigenteAte, inicio)),
          ),
        )
    : []
  const slotsOf = new Map<number, number[]>()
  if (current.length) {
    const rows = await tx
      .select()
      .from(schema.aulaFaixa)
      .where(inArray(schema.aulaFaixa.aulaId, current.map((c) => c.aula.id)))
    for (const r of rows) slotsOf.set(r.aulaId, [...(slotsOf.get(r.aulaId) ?? []), r.faixaHorarioId])
  }

  // Só a aula do PDF aberta e que já vale na data pode ser "a mesma". A que tem fim marcado
  // depois da data é encurtada; a que só começa depois dela sai (encerrarAulas apaga a que não
  // começou) — mantê-la deixaria a turma sem a aula entre a data e o começo dela.
  const fromPdf = new Map<string, number[]>()
  const toClose: number[] = []
  const manual: { id: number; turmaId: number; classSubjectId: number; weekday: number; slots: Set<number> }[] = []
  for (const { aula, turmaId } of current) {
    const slots = slotsOf.get(aula.id) ?? []
    if (aula.versaoHorarioId === null) {
      manual.push({ id: aula.id, turmaId, classSubjectId: aula.disciplinaTurmaId, weekday: aula.diaSemana, slots: new Set(slots) })
    } else if (aula.vigenteAte === null && aula.vigenteDesde <= inicio) {
      const key = lessonKey(aula.disciplinaTurmaId, aula.diaSemana, slots, aula.laboratorioNoHorario)
      fromPdf.set(key, [...(fromPdf.get(key) ?? []), aula.id])
    } else {
      toClose.push(aula.id)
    }
  }

  // As faixas já tomadas por disciplina da turma e dia, com os laboratórios de cada uma, pelas aulas
  // mantidas e pelas que entram. A turma dividida em grupos tem disciplinas diferentes na mesma
  // faixa, ou a mesma disciplina em laboratórios diferentes (RF021), e isso entra; a mesma disciplina
  // no mesmo laboratório, ou sem laboratório numa delas, grava só a primeira, e a outra vira pendência.
  const occupied = new Map<string, string[][]>()
  const labsOf = (lab: string | null) => laboratoriosDaAula(lab).map((l) => l.toLowerCase())
  const occupy = (classSubjectId: number, weekday: number, slotIds: number[], lab: string | null) => {
    for (const s of slotIds) {
      const key = `${classSubjectId}|${weekday}|${s}`
      occupied.set(key, [...(occupied.get(key) ?? []), labsOf(lab)])
    }
  }
  const isTaken = (classSubjectId: number, weekday: number, slotIds: number[], lab: string | null) => {
    const mine = labsOf(lab)
    return slotIds.some((s) =>
      (occupied.get(`${classSubjectId}|${weekday}|${s}`) ?? []).some((other) => !mine.length || !other.length || other.some((l) => mine.includes(l))),
    )
  }
  // Os docentes próprios das aulas do PDF que ficam (RF021): os da turma dividida, ou nenhum.
  const teacherIds = (names: string[]) => names.flatMap((n) => teachers.get(n) ?? [])
  const docentesDasAulas = new Map<number, number[]>()

  let kept = 0
  const toCreate: AulaQueEntra[] = []
  for (const group of groupLessons(data.lessons)) {
    const classId = classes.get(classKey(dados, group))
    const subjectId = subjects.get(`${group.courseAcronym}|${group.disciplina}`)
    const classSubjectId = classId !== undefined && subjectId !== undefined ? classSubjects.get(`${classId}|${subjectId}`) : undefined
    const weekday = DAY_TO_NUMBER[group.dia]
    const slotIds = group.orders.map((o) => timeSlots.get(`${group.turno}|${o}`))
    if (classId === undefined || classSubjectId === undefined || weekday === undefined || slotIds.some((s) => s === undefined)) continue
    const ids = slotIds as number[]
    const same = fromPdf.get(lessonKey(classSubjectId, weekday, ids, group.lab))
    if (same?.length) {
      const keptId = same.shift()!
      kept++
      occupy(classSubjectId, weekday, ids, group.lab)
      docentesDasAulas.set(keptId, group.dividida ? teacherIds(group.docentes) : [])
    } else {
      toCreate.push({ classId, classSubjectId, weekday, slotIds: ids, lab: group.lab, group })
    }
  }
  for (const ids of fromPdf.values()) toClose.push(...ids)

  // O que entra de fato: a aula feita à mão manda no horário dela e na disciplina dela — a do PDF
  // que bate no mesmo horário, ou que é da disciplina que alguém mexeu à mão na turma (uma aula
  // movida de segunda para sexta), não entra, senão a disciplina voltaria duplicada.
  const pendencias: horario.PendenciaDaImportacao[] = []
  const entram: AulaQueEntra[] = []
  for (const c of toCreate) {
    const clash = manual.find(
      (m) =>
        m.turmaId === c.classId &&
        (m.classSubjectId === c.classSubjectId || (m.weekday === c.weekday && c.slotIds.some((s) => m.slots.has(s)))),
    )
    const pending = { turma: classNames.get(c.classId) ?? className(c.group.schoolClass, dados.classShifts.get(c.group.schoolClass) ?? c.group.turno), disciplina: c.group.disciplina, dia: c.group.dia, faixas: c.group.orders }
    if (clash) {
      pendencias.push({ ...pending, motivo: "aula_manual", aulaManualId: clash.id })
      continue
    }
    if (isTaken(c.classSubjectId, c.weekday, c.slotIds, c.lab)) {
      pendencias.push({ ...pending, motivo: "choque_no_pdf", aulaManualId: null })
      continue
    }
    occupy(c.classSubjectId, c.weekday, c.slotIds, c.lab)
    entram.push(c)
  }

  // A aula que entra ligada à que sai é a mesma aula, alterada (RF026, RF027).
  const toCloseSet = new Set(toClose)
  const saem: AulaQueSai[] = current
    .filter((c) => toCloseSet.has(c.aula.id))
    .map(({ aula, turmaId }) => ({
      id: aula.id,
      turmaId,
      classSubjectId: aula.disciplinaTurmaId,
      weekday: aula.diaSemana,
      slots: slotsOf.get(aula.id) ?? [],
      lab: aula.laboratorioNoHorario,
    }))
  const todasAsFaixas = [...new Set([...saem.flatMap((s) => s.slots), ...entram.flatMap((e) => e.slotIds)])]
  const dasFaixas = todasAsFaixas.length
    ? await tx
        .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem, turno: schema.turno.nome })
        .from(schema.faixaHorario)
        .innerJoin(schema.turno, eq(schema.turno.id, schema.faixaHorario.turnoId))
        .where(inArray(schema.faixaHorario.id, todasAsFaixas))
    : []
  const ordens = new Map(dasFaixas.map((f) => [f.id, f.ordem]))
  const turnos = new Map(dasFaixas.map((f) => [f.id, f.turno]))
  const ordemDa = (faixa: number) => ordens.get(faixa) ?? 0
  const turnoDa = (faixas: number[]) => turnos.get(faixas[0]) ?? null
  const { ligadas, removidas } = ligar(entram, saem, ordemDa)
  // O laboratório vem do horário novo (RN21): a aula de laboratório não herda sala.
  const preferidas = await salasPreferidas(
    tx,
    [...ligadas].filter(([e]) => !e.lab).map(([, s]) => s.id),
    inicio,
  )

  // Encerra antes de gravar: a sala que a aula antiga solta pode ser a da nova.
  await encerrarAulas(tx, toClose, inicio)

  const gravadas = new Map<AulaQueEntra, { id: number; motivo: string | null }>()
  for (const c of entram) {
    const turma = locked.get(c.classId) ?? (await travarTurma(tx, c.classId))
    const anterior = ligadas.get(c)
    const gravada = await gravarAula(
      tx,
      {
        disciplinaTurmaId: c.classSubjectId,
        diaSemana: c.weekday,
        faixaIds: c.slotIds,
        laboratorioNoHorario: c.lab,
        vigenteDesde: inicio,
        versaoHorarioId: version.id,
      },
      turma,
      semestre,
      usuarioId,
      anterior && !c.lab ? (preferidas.get(anterior.id) ?? []) : [],
    )
    gravadas.set(c, gravada)
    if (c.group.dividida) docentesDasAulas.set(gravada.id, teacherIds(c.group.docentes))
  }
  await gravarDocentesDasAulas(tx, docentesDasAulas)

  const mudancas = await mudancasDaVersao(tx, { entram, removidas, ligadas, gravadas, ordemDa, turnoDa })
  const eventualidades = (await eventualidadesSemOcorrencia(tx, semestre.id))
    .filter((e) => !semOcorrenciaAntes.has(e.id))
    .map((e) => ({
      id: e.id,
      data: e.data,
      turma: e.turma,
      descricao: `${emBr(e.data)} · ${disponibilidade.ROTULO_DO_TIPO_DE_EVENTUALIDADE[e.tipo]}: ${
        e.disciplina ? `${e.disciplina}, ${faixasPorExtenso(e.faixas)}` : `${e.turno.nome.toLowerCase()} inteira`
      }`,
    }))

  return {
    versao: version.numero,
    turmas: new Set(data.lessons.map((l) => classKey(dados, l))).size,
    mantidas: kept,
    encerradas: toClose.length,
    novas: entram.length,
    inicio,
    pendencias,
    mudancas,
    eventualidadesSemOcorrencia: eventualidades,
  }
}

/** As mudanças da versão, com os nomes da turma e da disciplina, na ordem da turma, do dia e da faixa. */
async function mudancasDaVersao(
  tx: Transacao,
  v: {
    entram: AulaQueEntra[]
    removidas: AulaQueSai[]
    ligadas: Map<AulaQueEntra, AulaQueSai>
    gravadas: Map<AulaQueEntra, { id: number; motivo: string | null }>
    ordemDa: (faixa: number) => number
    turnoDa: (faixas: number[]) => string | null
  },
): Promise<horario.MudancaDaVersao[]> {
  const turmaIds = [...new Set([...v.entram.map((e) => e.classId), ...v.removidas.map((s) => s.turmaId)])]
  const disciplinaIds = [...new Set(v.removidas.map((s) => s.classSubjectId))]
  const [turmas, disciplinas] = await Promise.all([
    turmaIds.length ? tx.select({ id: schema.turma.id, nome: schema.turma.nome }).from(schema.turma).where(inArray(schema.turma.id, turmaIds)) : [],
    disciplinaIds.length
      ? tx
          .select({ id: schema.disciplinaTurma.id, nome: schema.disciplina.nome })
          .from(schema.disciplinaTurma)
          .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
          .where(inArray(schema.disciplinaTurma.id, disciplinaIds))
      : [],
  ])
  const turma = (id: number) => ({ id, nome: turmas.find((t) => t.id === id)?.nome ?? "" })
  const ordensDe = (faixas: number[]) => faixas.map(v.ordemDa)
  const ordenar: { chave: string; mudanca: horario.MudancaDaVersao }[] = []
  const chave = (turmaId: number, weekday: number, faixas: number[]) =>
    `${turma(turmaId).nome}|${weekday}|${String(Math.min(...ordensDe(faixas))).padStart(2, "0")}`

  for (const e of v.entram) {
    const anterior = v.ligadas.get(e)
    const gravada = v.gravadas.get(e)!
    ordenar.push({
      chave: chave(e.classId, e.weekday, e.slotIds),
      mudanca: {
        tipo: !anterior ? "incluida" : gravada.motivo === "sala_ocupada" ? "em_conflito" : "alterada",
        turma: turma(e.classId),
        disciplina: e.group.disciplina,
        antes: anterior ? descricaoDaAula(anterior.weekday, ordensDe(anterior.slots), v.turnoDa(anterior.slots), anterior.lab) : null,
        depois: descricaoDaAula(e.weekday, e.group.orders, v.turnoDa(e.slotIds), e.lab),
        aulaId: gravada.id,
      },
    })
  }
  for (const s of v.removidas) {
    ordenar.push({
      chave: chave(s.turmaId, s.weekday, s.slots),
      mudanca: {
        tipo: "removida",
        turma: turma(s.turmaId),
        disciplina: disciplinas.find((d) => d.id === s.classSubjectId)?.nome ?? "",
        antes: descricaoDaAula(s.weekday, ordensDe(s.slots), v.turnoDa(s.slots), s.lab),
        depois: null,
        aulaId: null,
      },
    })
  }
  return ordenar.sort((a, b) => a.chave.localeCompare(b.chave, "pt-BR")).map((x) => x.mudanca)
}

const detalhe = (data: { arquivo: string }) => ({ detalhe: `Importação do horário oficial ${data.arquivo}` })

export const importarHorarioOficial = alteracao({
  area: "horario_oficial",
  entrada: horario.importarHorarioOficial,
  async executar(ctx, data): Promise<horario.ResultadoDaImportacao> {
    return comAutor(ctx.db, ctx.usuario.id, (tx) => aplicarVersao(tx, ctx.usuario.id, data), detalhe(data))
  },
})

/**
 * A prévia da nova versão (RF026, RF027; RN43): a importação inteira numa transação sempre
 * desfeita. Mostra as mudanças, os conflitos, as aulas que não entram e as eventualidades que
 * ficam sem ocorrência, sem gravar nada.
 */
export const previaDaNovaVersao = alteracao({
  area: "horario_oficial",
  entrada: horario.previaDaNovaVersao,
  async executar(ctx, data): Promise<horario.ResultadoDaImportacao> {
    const resultado = await simular(ctx.db, (db) => comAutor(db, ctx.usuario.id, (tx) => aplicarVersao(tx, ctx.usuario.id, data), detalhe(data)))
    // As aulas da prévia não existem: a transação foi desfeita.
    return { ...resultado, mudancas: resultado.mudancas.map((m) => ({ ...m, aulaId: null })) }
  },
})
