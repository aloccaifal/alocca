/**
 * Sala da aula: conflito no período e propagação da sala de referência
 * (RN19, RN20, RN21, RN24, RN31, RN32).
 *
 * A alocação é por aula e tem vigência (RN23). Toda gravação de uso de sala
 * trava a sala antes de conferir o conflito, na mesma transação (D6).
 */
import { type Executor, type Transacao, travarSalas, type UsoDaSala, usosDaSala, schema } from "@aloca/database"
import type { alocacao as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm"

import { hoje, somarDias } from "../common"
import { vespera } from "./periods"

/** Dia da semana de uma data `aaaa-mm-dd`: 1 é segunda, 7 é domingo. */
function diaDaSemana(data: string) {
  const dia = new Date(`${data}T00:00:00Z`).getUTCDay()
  return dia === 0 ? 7 : dia
}

/**
 * Usos da sala que impedem a aula semanal no período: nas datas do dia da
 * semana e nas faixas pedidas, menos os da própria aula (RN31).
 */
export async function conflitosNoPeriodo(
  tx: Transacao,
  pedido: { salaId: number; diaSemana: number; faixaIds: readonly number[]; de: string; ate: string; aulaId?: number },
): Promise<UsoDaSala[]> {
  if (pedido.ate < pedido.de) return []
  const faixas = new Set(pedido.faixaIds)
  const usos = await usosDaSala(tx, pedido.salaId, pedido.de, pedido.ate)
  return usos.filter(
    (u) =>
      faixas.has(u.faixaHorarioId) &&
      diaDaSemana(u.data) === pedido.diaSemana &&
      !(u.tipo === "aula" && u.referenciaId === pedido.aulaId),
  )
}

/** A aula não usa a sala de referência: laboratório ou disciplina fora da sala (RN32). */
export async function motivoForaDaSala(db: Executor, aulaId: number): Promise<"laboratorio" | "disciplina_fora_da_sala" | null> {
  const [linha] = await db.select().from(schema.vwAulaForaDaSala).where(eq(schema.vwAulaForaDaSala.aulaId, aulaId))
  return linha?.motivo ?? null
}

/** Um trecho de uma vigência: `ate` nulo vai até o fim do semestre. */
export interface TrechoDaSala {
  salaId: number
  de: string
  ate: string | null
}

/**
 * A sala de referência da turma em cada trecho do período (RN23). Antes de uma
 * troca vale a sala antiga; a turma sem vigência no começo do período fica sem
 * sala nesse começo.
 */
export async function salasDeReferenciaNoPeriodo(db: Executor, turmaId: number, periodo: { de: string; ate: string }): Promise<TrechoDaSala[]> {
  const { turmaSalaReferencia: v } = schema
  const linhas = await db
    .select({ salaId: v.salaId, de: v.vigenteDesde, ate: v.vigenteAte })
    .from(v)
    .where(and(eq(v.turmaId, turmaId), lte(v.vigenteDesde, periodo.ate), or(isNull(v.vigenteAte), gte(v.vigenteAte, periodo.de))))
    .orderBy(asc(v.vigenteDesde))
  return linhas.map((l) => ({ salaId: l.salaId, de: l.de > periodo.de ? l.de : periodo.de, ate: l.ate }))
}

/**
 * A turma já está na sala em todo o período: as vigências são dessa sala,
 * começam na primeira data, seguem sem buraco e a última vai até o fim.
 */
export async function jaEstaNaSala(db: Executor, turmaId: number, salaId: number, periodo: { de: string; ate: string }) {
  const vigencias = await salasDeReferenciaNoPeriodo(db, turmaId, periodo)
  if (vigencias.length === 0 || vigencias[0].de !== periodo.de) return false
  let cobreAte = periodo.de
  for (const v of vigencias) {
    if (v.salaId !== salaId || v.de > somarDias(cobreAte, 1)) return false
    if (v.ate === null) return true
    if (v.ate > cobreAte) cobreAte = v.ate
  }
  return cobreAte >= periodo.ate
}

/**
 * Um pedaço de período sem sala. `fim` é o `vigente_ate` da alocação que o
 * preencher: a data em que ele acaba, ou nulo quando vai até o fim da aula.
 */
export interface Janela {
  de: string
  ate: string
  fim: string | null
}

/** Os pedaços do período que as alocações dadas não cobrem. */
export function janelasLivres(periodo: { de: string; ate: string }, ocupadas: { de: string; ate: string | null }[]): Janela[] {
  const janelas: Janela[] = []
  let cursor = periodo.de
  for (const o of [...ocupadas].sort((a, b) => a.de.localeCompare(b.de))) {
    if (cursor > periodo.ate) break
    if (o.de > cursor) {
      const ate = vespera(o.de) < periodo.ate ? vespera(o.de) : periodo.ate
      janelas.push({ de: cursor, ate, fim: ate })
    }
    if (o.ate === null) return janelas
    const depois = somarDias(o.ate, 1)
    if (depois > cursor) cursor = depois
  }
  if (cursor <= periodo.ate) janelas.push({ de: cursor, ate: periodo.ate, fim: null })
  return janelas
}

/** Divide a janela nos pedaços de cada segmento, com o `fim` de cada pedaço. */
function dividir<T extends { de: string; ate: string | null }>(janela: Janela, segmentos: T[]): (Janela & { segmento: T | null })[] {
  const pedacos: (Janela & { segmento: T | null })[] = []
  const comFim = (de: string, ate: string, segmento: T | null) =>
    pedacos.push({ de, ate, fim: ate < janela.ate ? ate : janela.fim, segmento })
  let cursor = janela.de
  for (const s of [...segmentos].sort((a, b) => a.de.localeCompare(b.de))) {
    if (cursor > janela.ate) break
    const ateDoSegmento = s.ate ?? janela.ate
    if (ateDoSegmento < cursor || s.de > janela.ate) continue
    if (s.de > cursor) comFim(cursor, vespera(s.de), null)
    const de = s.de > cursor ? s.de : cursor
    const ate = ateDoSegmento < janela.ate ? ateDoSegmento : janela.ate
    comFim(de, ate, s)
    cursor = somarDias(ate, 1)
  }
  if (cursor <= janela.ate) comFim(cursor, janela.ate, null)
  return pedacos
}

export interface AulaParaAlocar {
  id: number
  diaSemana: number
  faixaIds: number[]
  laboratorioNoHorario: string | null
  turma: { id: number; turnoId: number }
}

/** Os laboratórios da turma dividida ficam juntos no texto da aula, separados assim (RF021). */
export const SEPARADOR_DE_LABORATORIOS = " / "

/** Os laboratórios da aula: um, ou dois na turma dividida (RF021). */
export function laboratoriosDaAula(texto: string | null): string[] {
  return texto
    ? texto
        // Um espaço de cada lado basta para separar; o trim tira os espaços a mais.
        .split(/\s\/\s/)
        .map((l) => l.trim())
        .filter(Boolean)
    : []
}

/** Junta os laboratórios da aula numa ordem fixa: a mesma aula tem sempre o mesmo texto. */
export function juntarLaboratorios(laboratorios: string[]): string | null {
  if (!laboratorios.length) return null
  return [...laboratorios].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })).join(SEPARADOR_DE_LABORATORIOS)
}

/** Para onde a aula vai, sem gravar nada: a gravação e a prévia usam a mesma decisão. */
export type DestinoDaAula =
  | { tipo: "fora_da_sala" }
  /** As salas dos laboratórios associados; o laboratório ainda sem sala fica de fora. */
  | { tipo: "laboratorio"; salaIds: number[] }
  | { tipo: "contraturno" }
  | { tipo: "sala_referencia"; trechos: TrechoDaSala[] }

/**
 * A sala que a aula deve ter no período, como a gravação manual do protótipo
 * (RN19, RN21, RN24, RN32):
 *
 * - laboratório do horário associado a uma sala: o laboratório (RN21);
 * - disciplina fora da sala: nenhuma sala, e não é pendência (RN32);
 * - aula no outro turno: fica sem sala, como contraturno;
 * - senão, a sala de referência da turma em cada trecho do período (RN23).
 */
export async function destinoDaAula(db: Executor, aula: AulaParaAlocar, periodo: { de: string; ate: string }): Promise<DestinoDaAula> {
  if (aula.laboratorioNoHorario) {
    // Cada laboratório pelo nome dele no horário (o PDF) ou pelo código da sala (a planilha modelo, RF025).
    const nomes = laboratoriosDaAula(aula.laboratorioNoHorario)
    const salas = await db
      .select({ id: schema.sala.id, codigo: schema.sala.codigo, nome: schema.sala.nomeNoHorario })
      .from(schema.sala)
      .where(
        and(
          eq(schema.sala.situacao, "ativa"),
          or(
            inArray(sql`lower(${schema.sala.nomeNoHorario})`, nomes.map((n) => n.toLowerCase())),
            inArray(schema.sala.codigo, nomes.map((n) => n.toUpperCase())),
          ),
        ),
      )
    const salaIds = nomes
      .map((n) => (salas.find((s) => s.nome?.toLowerCase() === n.toLowerCase()) ?? salas.find((s) => s.codigo === n.toUpperCase()))?.id)
      .filter((id): id is number => id !== undefined)
    return { tipo: "laboratorio", salaIds: [...new Set(salaIds)] }
  }
  if (await motivoForaDaSala(db, aula.id)) return { tipo: "fora_da_sala" }

  const turnos = await db
    .selectDistinct({ turnoId: schema.faixaHorario.turnoId })
    .from(schema.faixaHorario)
    .where(inArray(schema.faixaHorario.id, aula.faixaIds))
  if (turnos.some((t) => t.turnoId !== aula.turma.turnoId)) return { tipo: "contraturno" }
  return { tipo: "sala_referencia", trechos: await salasDeReferenciaNoPeriodo(db, aula.turma.id, periodo) }
}

/** As salas que o destino pode usar: travadas juntas, em ordem de id, antes de gravar. */
export function salasDoDestino(destino: DestinoDaAula): number[] {
  if (destino.tipo === "laboratorio") return destino.salaIds
  if (destino.tipo === "sala_referencia") return destino.trechos.map((t) => t.salaId)
  return []
}

/** Se a sala está livre nas faixas da aula em todo o período. Trava a sala antes de conferir. */
async function livreNoPeriodo(tx: Transacao, aula: AulaParaAlocar, salaId: number, periodo: { de: string; ate: string }) {
  await travarSalas(tx, [salaId])
  const conflitos = await conflitosNoPeriodo(tx, {
    salaId,
    diaSemana: aula.diaSemana,
    faixaIds: aula.faixaIds,
    de: periodo.de,
    ate: periodo.ate,
    aulaId: aula.id,
  })
  return conflitos.length === 0
}

/** Grava a sala da aula no período, se ela estiver livre. `fim` nulo deixa a alocação aberta. Devolve se gravou. */
async function alocarSeLivre(
  tx: Transacao,
  aula: AulaParaAlocar,
  sala: { salaId: number; origem: c.OrigemDaSala },
  periodo: { de: string; ate: string },
  usuarioId: number,
  fim: string | null,
) {
  if (!(await livreNoPeriodo(tx, aula, sala.salaId, periodo))) return false
  await tx.insert(schema.alocacao).values({
    aulaId: aula.id,
    salaId: sala.salaId,
    origem: sala.origem,
    vigenteDesde: periodo.de,
    vigenteAte: fim,
    confirmadaPor: usuarioId,
  })
  return true
}

/** Dá ao pedaço a sala do destino: o laboratório, ou a sala de referência de cada trecho. */
async function gravarDestino(
  tx: Transacao,
  aula: AulaParaAlocar,
  destino: DestinoDaAula,
  pedaco: Janela,
  usuarioId: number,
): Promise<c.MotivoSemSala | null> {
  switch (destino.tipo) {
    case "fora_da_sala":
      return null
    case "contraturno":
      return "contraturno"
    case "laboratorio": {
      // A turma dividida recebe os dois laboratórios, uma alocação por sala, ou nenhum (RF021), como
      // na prévia da volta às salas: com um deles ocupado, a aula fica sem sala e vira pendência. Com
      // só um laboratório gravado, ela pareceria ter sala, e o que falta não apareceria em lugar nenhum.
      for (const salaId of destino.salaIds) {
        if (!(await livreNoPeriodo(tx, aula, salaId, pedaco))) return "sala_ocupada"
      }
      for (const salaId of destino.salaIds) {
        await alocarSeLivre(tx, aula, { salaId, origem: "horario_oficial" }, pedaco, usuarioId, pedaco.fim)
      }
      return null
    }
    case "sala_referencia": {
      const trechos = destino.trechos.filter((t) => t.de <= pedaco.ate && (t.ate === null || t.ate >= pedaco.de))
      if (trechos.length === 0) return "turma_sem_sala"
      let ocupada = false
      for (const trecho of trechos) {
        const de = trecho.de > pedaco.de ? trecho.de : pedaco.de
        const ate = trecho.ate !== null && trecho.ate < pedaco.ate ? trecho.ate : pedaco.ate
        const fim = ate < pedaco.ate ? ate : pedaco.fim
        if (!(await alocarSeLivre(tx, aula, { salaId: trecho.salaId, origem: "sala_referencia" }, { de, ate }, usuarioId, fim))) ocupada = true
      }
      if (ocupada) return "sala_ocupada"
      return trechos[0].de > pedaco.de ? "turma_sem_sala" : null
    }
  }
}

/** Uma sala que a aula já tinha num trecho (ajuste ou encaixe), para continuar nele (RN20). */
export interface SalaPreferida {
  salaId: number
  origem: c.OrigemDaSala
  de: string
  ate: string | null
}

/**
 * Dá à aula, nas datas em que ela ainda não tem sala, a sala que ela deve ter
 * (`destinoDaAula`). As `preferidas` (a sala ajustada ou encaixada antes,
 * RN20) ficam nos trechos delas, se estiverem livres; o resto recebe a sala de
 * referência que vale em cada data (RN23). A aula fica sem sala onde a sala
 * estiver ocupada (RN24) ou onde a turma não tinha sala. As salas são travadas
 * juntas, em ordem de id, antes de conferir o conflito.
 */
export async function darSalaAAula(
  tx: Transacao,
  aula: AulaParaAlocar,
  periodo: { de: string; ate: string },
  usuarioId: number,
  preferidas: SalaPreferida[] = [],
): Promise<c.MotivoSemSala | null> {
  const { alocacao } = schema
  const ocupadas = await tx
    .select({ de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
    .from(alocacao)
    .where(and(eq(alocacao.aulaId, aula.id), lte(alocacao.vigenteDesde, periodo.ate), or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, periodo.de))))
  const janelas = janelasLivres(periodo, ocupadas)
  if (janelas.length === 0) return null

  const destino = await destinoDaAula(tx, aula, periodo)
  await travarSalas(tx, [...salasDoDestino(destino), ...preferidas.map((p) => p.salaId)])
  const motivos: (c.MotivoSemSala | null)[] = []
  for (const janela of janelas) {
    for (const pedaco of dividir(janela, preferidas)) {
      if (pedaco.segmento) {
        const { salaId, origem } = pedaco.segmento
        motivos.push((await alocarSeLivre(tx, aula, { salaId, origem }, pedaco, usuarioId, pedaco.fim)) ? null : "sala_ocupada")
      } else {
        motivos.push(await gravarDestino(tx, aula, destino, pedaco, usuarioId))
      }
    }
  }
  return motivos.find((m) => m === "sala_ocupada") ?? motivos.find((m) => m !== null) ?? null
}

/**
 * Dá a sala às aulas que a citam no horário e ainda estão sem ela, nos semestres que não terminaram
 * (UC07, RN21). A aula cita o laboratório pelo nome no horário (o PDF) ou pelo código da sala (a
 * planilha modelo, RF025), como em `destinoDaAula`. Roda quando a sala é incluída ou ganha outro nome
 * no horário: sem isso, só uma nova importação levaria a sala às aulas já gravadas. As datas passadas
 * do semestre de trabalho ficam como foram (RN56). Devolve quantas aulas receberam sala.
 */
export async function alocarAulasDoLaboratorio(
  tx: Transacao,
  sala: { id: number; codigo: string; nomeNoHorario: string | null },
  usuarioId: number,
): Promise<number> {
  const { semestre, turma, disciplinaTurma, aula, aulaFaixa } = schema
  // Como em `destinoDaAula`: só a sala ativa recebe aula.
  const [atual] = await tx.select({ situacao: schema.sala.situacao }).from(schema.sala).where(eq(schema.sala.id, sala.id))
  if (atual?.situacao !== "ativa") return 0
  const dia = hoje()
  const chave = sala.nomeNoHorario?.trim().toLowerCase() ?? null
  // Também como em `destinoDaAula`, o nome no horário vem antes do código: o texto que é nome de outra
  // sala ativa cita aquela sala, e não esta, mesmo que seja igual ao código desta.
  const nomesDeOutras = new Set(
    (
      await tx
        .select({ nome: schema.sala.nomeNoHorario })
        .from(schema.sala)
        .where(and(eq(schema.sala.situacao, "ativa"), isNotNull(schema.sala.nomeNoHorario), ne(schema.sala.id, sala.id)))
    ).map((x) => x.nome!.toLowerCase()),
  )
  const citaASala = (laboratorio: string) =>
    laboratorio.toLowerCase() === chave || (laboratorio.toUpperCase() === sala.codigo && !nomesDeOutras.has(laboratorio.toLowerCase()))
  const semestres = await tx
    .select()
    .from(semestre)
    .where(and(inArray(semestre.situacao, ["em_preparacao", "de_trabalho"]), gte(semestre.fim, dia)))
  // Na turma dividida, a aula pode já ter a sala do outro laboratório: esta entra junto.
  const salasDoNome = [sala.id]
  let comSala = 0
  for (const s of semestres) {
    const inicio = s.situacao === "de_trabalho" && dia > s.inicio ? dia : s.inicio
    const aulas = await tx
      .select({ aula, turma: { id: turma.id, turnoId: turma.turnoId } })
      .from(aula)
      .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
      .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
      .where(and(eq(turma.semestreId, s.id), isNotNull(aula.laboratorioNoHorario), or(isNull(aula.vigenteAte), gte(aula.vigenteAte, inicio))))
    for (const { aula: a, turma: t } of aulas) {
      if (!laboratoriosDaAula(a.laboratorioNoHorario).some(citaASala)) continue
      const de = a.vigenteDesde > inicio ? a.vigenteDesde : inicio
      const ate = a.vigenteAte !== null && a.vigenteAte < s.fim ? a.vigenteAte : s.fim
      if (de > ate) continue
      const faixaIds = (await tx.select({ id: aulaFaixa.faixaHorarioId }).from(aulaFaixa).where(eq(aulaFaixa.aulaId, a.id))).map((f) => f.id)
      const antes = await tx.select({ id: schema.alocacao.id }).from(schema.alocacao).where(eq(schema.alocacao.aulaId, a.id))
      const paraAlocar = { id: a.id, diaSemana: a.diaSemana, faixaIds, laboratorioNoHorario: a.laboratorioNoHorario, turma: t }
      await darSalaAAula(tx, paraAlocar, { de, ate }, usuarioId)
      await completarLaboratorios(tx, paraAlocar, salasDoNome, { de, ate }, usuarioId)
      const depois = await tx.select({ id: schema.alocacao.id }).from(schema.alocacao).where(eq(schema.alocacao.aulaId, a.id))
      if (depois.length > antes.length) comSala += 1
    }
  }
  return comSala
}

/**
 * Na turma dividida em dois laboratórios (RF021), a aula pode ter recebido só a sala do laboratório
 * que já estava associado. Quando o outro é associado, ele entra nos mesmos trechos em que a aula está
 * no primeiro (origem `horario_oficial`), se estiver livre neles. Só as lacunas: os pedaços em que a
 * aula já tem essa sala, e as salas ajustadas ou encaixadas à mão, ficam como estão.
 */
async function completarLaboratorios(
  tx: Transacao,
  aula: AulaParaAlocar,
  salaIds: number[],
  periodo: { de: string; ate: string },
  usuarioId: number,
) {
  if (!salaIds.length || laboratoriosDaAula(aula.laboratorioNoHorario).length < 2) return
  const { alocacao } = schema
  const doPeriodo = await tx
    .select({ salaId: alocacao.salaId, origem: alocacao.origem, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte })
    .from(alocacao)
    .where(and(eq(alocacao.aulaId, aula.id), lte(alocacao.vigenteDesde, periodo.ate), or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, periodo.de))))
  for (const salaId of salaIds) {
    for (const outro of doPeriodo.filter((x) => x.origem === "horario_oficial" && x.salaId !== salaId)) {
      const de = outro.de > periodo.de ? outro.de : periodo.de
      const ate = outro.ate !== null && outro.ate < periodo.ate ? outro.ate : periodo.ate
      if (de > ate) continue
      // Os pedaços do trecho em que a aula ainda não tem esta sala: ela pode já cobrir parte dele.
      const dela = doPeriodo.filter((x) => x.salaId === salaId)
      for (const janela of janelasLivres({ de, ate }, dela)) {
        // O fim da última lacuna acompanha o trecho do outro laboratório: aberto, se o dele é aberto.
        const fim = janela.fim === null && outro.ate === null ? null : janela.ate
        await alocarSeLivre(tx, aula, { salaId, origem: "horario_oficial" }, { de: janela.de, ate: janela.ate }, usuarioId, fim)
      }
    }
  }
}
