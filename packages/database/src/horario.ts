import { and, eq, inArray, sql } from "drizzle-orm"

import {
  aula,
  aulaFaixa,
  usuario,
  curso,
  disciplina,
  disciplinaTurma,
  disciplinaTurmaDocente,
  docente,
  faixaHorario,
  semestre,
  turma,
  turno,
  versaoHorario,
} from "./schema"
import type { Executor, Transacao } from "./types"
import { comAutor } from "./transaction"

/**
 * Escrita e leitura do horário oficial importado. O banco é normalizado: a aula não guarda disciplina
 * nem docente — ela aponta para `disciplina_turma`, que liga turma e disciplina, e os docentes vêm por
 * `disciplina_turma_docente`. Importar o PDF é preencher essa cadeia inteira numa transação: metade da
 * importação gravada é pior que nenhuma.
 */

const DIA_NUMERO: Record<string, number> = {
  Segunda: 1,
  Terça: 2,
  Quarta: 3,
  Quinta: 4,
  Sexta: 5,
  Sábado: 6,
}

const NIVEL_DO_CADASTRO: Record<string, "tecnico_integrado" | "subsequente" | "proeja" | "superior"> = {
  "Técnico integrado": "tecnico_integrado",
  Subsequente: "subsequente",
  PROEJA: "proeja",
  Superior: "superior",
}

export type AulaImportada = {
  /** Código da turma como o PDF escreve, sem turno ("211C"). */
  turma: string
  turno: string
  cursoSigla: string
  cursoNome: string
  nivel: string
  dia: string
  /** Ordem da faixa dentro do turno (1..8). */
  ordem: number
  inicio: string
  fim: string
  disciplina: string
  docente: string | null
  laboratorio: string | null
}

export type ImportacaoHorario = {
  semestreCodigo: string
  semestreInicio: string
  semestreFim: string
  arquivo: string
  formato: "pdf" | "planilha"
  aulas: AulaImportada[]
}

export type ResultadoImportacao = { versao: number; turmas: number; aulas: number }

/**
 * `turma.nome` é único no semestre (`turma_nome_no_semestre`), mas o PDF usa o mesmo código para o
 * Manhã e para a Tarde. O nome carrega os dois e a leitura desfaz. É o único lugar onde essa regra
 * mora: trocar o formato é trocar esta função e a que desfaz, nada mais.
 */
export function nomeDaTurma(codigo: string, turnoNome: string): string {
  return `${codigo} ${turnoNome}`
}

function codigoDaTurma(nome: string): string {
  return nome.replace(/ (Manhã|Tarde|Noite)$/, "")
}

/** `tx.execute` do node-postgres devolve `{ rows }`; aqui sai sempre o array de linhas. */
async function consultar<T>(tx: Transacao, consulta: Parameters<Transacao["execute"]>[0]): Promise<T[]> {
  const resultado = (await tx.execute(consulta)) as unknown as { rows?: T[] } | T[]
  return Array.isArray(resultado) ? resultado : (resultado.rows ?? [])
}

/**
 * Espelho em JS de `chave_texto(text)` no Postgres (minúsculo, sem acento, espaço colapsado). Serve só
 * para casar no JS o que o Postgres casou no insert; quem decide igualdade no banco é a função SQL.
 */
function chaveTexto(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .replace(/[áàâãä]/g, "a")
    .replace(/[éèêë]/g, "e")
    .replace(/[íìîï]/g, "i")
    .replace(/[óòôõö]/g, "o")
    .replace(/[úùûü]/g, "u")
    .replace(/ç/g, "c")
    .replace(/ñ/g, "n")
    .replace(/\s+/g, " ")
}

async function garantirSemestre(tx: Transacao, dados: ImportacaoHorario) {
  const existente = await tx.select().from(semestre).where(eq(semestre.codigo, dados.semestreCodigo)).limit(1)
  if (existente[0]) return existente[0]
  // Só um semestre pode estar "de trabalho" (índice único parcial); se já tem, este entra em preparação.
  const temTrabalho = await tx.select({ id: semestre.id }).from(semestre).where(eq(semestre.situacao, "de_trabalho")).limit(1)
  const [inserido] = await tx
    .insert(semestre)
    .values({
      codigo: dados.semestreCodigo,
      inicio: dados.semestreInicio,
      fim: dados.semestreFim,
      situacao: temTrabalho[0] ? "em_preparacao" : "de_trabalho",
    })
    .returning()
  return inserido
}

async function garantirCursos(tx: Transacao, dados: ImportacaoHorario): Promise<Map<string, number>> {
  const pedidos = new Map<string, { nome: string; nivel: string }>()
  for (const a of dados.aulas) pedidos.set(a.cursoSigla, { nome: a.cursoNome, nivel: a.nivel })
  if (!pedidos.size) return new Map()
  const siglas = [...pedidos.keys()]
  const existentes = await tx.select({ sigla: curso.sigla }).from(curso).where(inArray(curso.sigla, siglas))
  const jaTem = new Set(existentes.map((c) => c.sigla))
  const faltando = siglas.filter((s) => !jaTem.has(s))
  if (faltando.length) {
    await tx.insert(curso).values(
      faltando.map((sigla) => ({
        sigla,
        nome: pedidos.get(sigla)!.nome,
        nivel: NIVEL_DO_CADASTRO[pedidos.get(sigla)!.nivel] ?? "tecnico_integrado",
        situacao: "ativo" as const,
      })),
    )
  }
  const todos = await tx.select({ sigla: curso.sigla, id: curso.id }).from(curso).where(inArray(curso.sigla, siglas))
  return new Map(todos.map((c) => [c.sigla, c.id]))
}

async function garantirTurmas(
  tx: Transacao,
  semestreId: number,
  cursos: Map<string, number>,
  turnos: Map<string, number>,
  dados: ImportacaoHorario,
): Promise<Map<string, number>> {
  const pedidas = new Map<string, { nome: string; cursoId: number; turnoId: number }>()
  for (const a of dados.aulas) {
    const cursoId = cursos.get(a.cursoSigla)
    const turnoId = turnos.get(a.turno)
    if (cursoId === undefined || turnoId === undefined) continue
    pedidas.set(`${a.turma}|${a.turno}`, { nome: nomeDaTurma(a.turma, a.turno), cursoId, turnoId })
  }
  if (!pedidas.size) return new Map()

  const unicas = new Map<string, { nome: string; cursoId: number; turnoId: number }>()
  for (const t of pedidas.values()) unicas.set(t.nome.toLowerCase(), t)
  const nomes = [...unicas.keys()]
  const existentes = await tx
    .select({ id: turma.id, nome: turma.nome })
    .from(turma)
    .where(and(eq(turma.semestreId, semestreId), inArray(sql`lower(${turma.nome})`, nomes)))
  const porNome = new Map(existentes.map((t) => [t.nome.toLowerCase(), t.id]))
  const faltando = nomes.filter((n) => !porNome.has(n))
  if (faltando.length) {
    await tx.insert(turma).values(
      faltando.map((n) => {
        const t = unicas.get(n)!
        return {
          semestreId,
          cursoId: t.cursoId,
          turnoId: t.turnoId,
          nome: t.nome,
          origemCadastro: "horario_oficial" as const,
          deIngresso: false,
          reoferta: false,
        }
      }),
    )
    const inseridas = await tx
      .select({ id: turma.id, nome: turma.nome })
      .from(turma)
      .where(and(eq(turma.semestreId, semestreId), inArray(sql`lower(${turma.nome})`, faltando)))
    for (const t of inseridas) porNome.set(t.nome.toLowerCase(), t.id)
  }
  const saida = new Map<string, number>()
  for (const [chave, t] of pedidas) {
    const id = porNome.get(t.nome.toLowerCase())
    if (id !== undefined) saida.set(chave, id)
  }
  return saida
}

/** `disciplina` tem índice único em `(curso_id, chave_texto(nome))`: quem casa é o Postgres, não o JS. */
async function garantirDisciplinas(
  tx: Transacao,
  cursos: Map<string, number>,
  dados: ImportacaoHorario,
): Promise<Map<string, number>> {
  const pedidas = new Map<string, { cursoId: number; nome: string }>()
  for (const a of dados.aulas) {
    const cursoId = cursos.get(a.cursoSigla)
    if (cursoId === undefined) continue
    pedidas.set(`${a.cursoSigla}|${a.disciplina}`, { cursoId, nome: a.disciplina })
  }
  if (!pedidas.size) return new Map()

  const porCurso = new Map<number, Set<string>>()
  for (const t of pedidas.values()) porCurso.set(t.cursoId, new Set([...(porCurso.get(t.cursoId) ?? []), t.nome]))

  const porChave = new Map<string, number>()
  for (const [cursoId, nomes] of porCurso) {
    const rows = await consultar<{ id: number; nome: string }>(
      tx,
      sql`select id, nome from disciplina where curso_id = ${cursoId} and chave_texto(nome) in (${sql.join(
        [...nomes].map((n) => sql`chave_texto(${n})`),
        sql`,`,
      )})`,
    )
    for (const r of rows) porChave.set(`${cursoId}|${chaveTexto(r.nome)}`, r.id)
  }
  const candidatas = [
    ...new Map(
      [...pedidas.values()].map((t) => [`${t.cursoId}|${chaveTexto(t.nome)}`, t] as const),
    ).values(),
  ]
  const faltando = candidatas.filter((t) => !porChave.has(`${t.cursoId}|${chaveTexto(t.nome)}`))
  if (faltando.length) {
    // onConflictDoNothing: se a nossa normalização divergir da do banco, a constraint decide, e a
    // reconsulta abaixo recupera o id que já existia em vez de estourar a importação inteira.
    await tx
      .insert(disciplina)
      .values(faltando.map((t) => ({ cursoId: t.cursoId, nome: t.nome })))
      .onConflictDoNothing()
    for (const t of faltando) {
      const resgate = await consultar<{ id: number }>(
        tx,
        sql`select id from disciplina where curso_id = ${t.cursoId} and chave_texto(nome) = chave_texto(${t.nome}) limit 1`,
      )
      const id = resgate[0]?.id
      if (id !== undefined) porChave.set(`${t.cursoId}|${chaveTexto(t.nome)}`, id)
    }
  }
  const saida = new Map<string, number>()
  for (const [chave, t] of pedidas) {
    const id = porChave.get(`${t.cursoId}|${chaveTexto(t.nome)}`)
    if (id !== undefined) saida.set(chave, id)
  }
  return saida
}

async function garantirDocentes(tx: Transacao, dados: ImportacaoHorario): Promise<Map<string, number>> {
  const nomes = [...new Set(dados.aulas.map((a) => a.docente).filter((n): n is string => !!n))]
  if (!nomes.length) return new Map()
  const rows = await consultar<{ id: number; nome: string }>(
    tx,
    sql`select id, nome from docente where chave_texto(nome) in (${sql.join(
      nomes.map((n) => sql`chave_texto(${n})`),
      sql`,`,
    )})`,
  )
  const porChave = new Map(rows.map((r) => [chaveTexto(r.nome), r.id]))
  const faltando = [
    ...new Map(nomes.map((n) => [chaveTexto(n), n] as const)).values(),
  ].filter((n) => !porChave.has(chaveTexto(n)))
  if (faltando.length) {
    await tx.insert(docente).values(faltando.map((nome) => ({ nome }))).onConflictDoNothing()
    const resgate = await consultar<{ id: number; nome: string }>(
      tx,
      sql`select id, nome from docente where chave_texto(nome) in (${sql.join(
        faltando.map((n) => sql`chave_texto(${n})`),
        sql`,`,
      )})`,
    )
    for (const r of resgate) porChave.set(chaveTexto(r.nome), r.id)
  }
  const saida = new Map<string, number>()
  for (const n of nomes) {
    const id = porChave.get(chaveTexto(n))
    if (id !== undefined) saida.set(n, id)
  }
  return saida
}

async function garantirVinculos(
  tx: Transacao,
  turmas: Map<string, number>,
  disciplinas: Map<string, number>,
  docentes: Map<string, number>,
  dados: ImportacaoHorario,
): Promise<Map<string, number>> {
  const pares = new Map<string, { turmaId: number; disciplinaId: number }>()
  for (const a of dados.aulas) {
    const turmaId = turmas.get(`${a.turma}|${a.turno}`)
    const disciplinaId = disciplinas.get(`${a.cursoSigla}|${a.disciplina}`)
    if (turmaId === undefined || disciplinaId === undefined) continue
    pares.set(`${turmaId}|${disciplinaId}`, { turmaId, disciplinaId })
  }
  if (!pares.size) return new Map()

  const turmaIds = [...new Set([...pares.values()].map((p) => p.turmaId))]
  const existentes = await tx
    .select({ id: disciplinaTurma.id, turmaId: disciplinaTurma.turmaId, disciplinaId: disciplinaTurma.disciplinaId })
    .from(disciplinaTurma)
    .where(inArray(disciplinaTurma.turmaId, turmaIds))
  const jaTem = new Set(existentes.map((r) => `${r.turmaId}|${r.disciplinaId}`))
  const faltando = [...pares.values()].filter((p) => !jaTem.has(`${p.turmaId}|${p.disciplinaId}`))
  if (faltando.length) {
    const inseridas = await tx
      .insert(disciplinaTurma)
      .values(faltando.map((p) => ({ turmaId: p.turmaId, disciplinaId: p.disciplinaId })))
      .returning({ id: disciplinaTurma.id, turmaId: disciplinaTurma.turmaId, disciplinaId: disciplinaTurma.disciplinaId })
    existentes.push(...inseridas)
  }
  const porPar = new Map(existentes.map((r) => [`${r.turmaId}|${r.disciplinaId}`, r.id]))
  const saida = new Map<string, number>()
  for (const [chave, p] of pares) {
    const id = porPar.get(`${p.turmaId}|${p.disciplinaId}`)
    if (id !== undefined) saida.set(chave, id)
  }

  // Docente por (turma, disciplina): o PDF repete o mesmo professor em dezenas de faixas, o vínculo é um só.
  const vinculos = new Map<string, { disciplinaTurmaId: number; docenteId: number }>()
  for (const a of dados.aulas) {
    const turmaId = turmas.get(`${a.turma}|${a.turno}`)
    const disciplinaId = disciplinas.get(`${a.cursoSigla}|${a.disciplina}`)
    const docenteId = a.docente ? docentes.get(a.docente) : undefined
    if (turmaId === undefined || disciplinaId === undefined || docenteId === undefined) continue
    const disciplinaTurmaId = porPar.get(`${turmaId}|${disciplinaId}`)
    if (disciplinaTurmaId === undefined) continue
    vinculos.set(`${disciplinaTurmaId}|${docenteId}`, { disciplinaTurmaId, docenteId })
  }
  if (vinculos.size) {
    const jaLigados = new Set(
      (
        await tx
          .select({ dt: disciplinaTurmaDocente.disciplinaTurmaId, d: disciplinaTurmaDocente.docenteId })
          .from(disciplinaTurmaDocente)
          .where(inArray(disciplinaTurmaDocente.disciplinaTurmaId, [...new Set([...vinculos.values()].map((v) => v.disciplinaTurmaId))]))
      ).map((r) => `${r.dt}|${r.d}`),
    )
    const novos = [...vinculos.values()].filter((v) => !jaLigados.has(`${v.disciplinaTurmaId}|${v.docenteId}`))
    if (novos.length) {
      await tx
        .insert(disciplinaTurmaDocente)
        .values(novos.map((v) => ({ disciplinaTurmaId: v.disciplinaTurmaId, docenteId: v.docenteId })))
        .onConflictDoNothing()
    }
  }
  return saida
}

async function garantirFaixas(
  tx: Transacao,
  semestreId: number,
  turnos: Map<string, number>,
  dados: ImportacaoHorario,
): Promise<Map<string, number>> {
  const pedidas = new Map<string, { turnoId: number; ordem: number; inicio: string; fim: string }>()
  for (const a of dados.aulas) {
    const turnoId = turnos.get(a.turno)
    if (turnoId === undefined) continue
    pedidas.set(`${a.turno}|${a.ordem}`, { turnoId, ordem: a.ordem, inicio: a.inicio, fim: a.fim })
  }
  if (!pedidas.size) return new Map()

  const existentes = await tx
    .select({ id: faixaHorario.id, turnoId: faixaHorario.turnoId, ordem: faixaHorario.ordem })
    .from(faixaHorario)
    .where(eq(faixaHorario.semestreId, semestreId))
  const porChave = new Map(existentes.map((f) => [`${f.turnoId}|${f.ordem}`, f.id]))
  const novos = [
    ...new Map([...pedidas.values()].map((f) => [`${f.turnoId}|${f.ordem}`, f] as const)).values(),
  ].filter((f) => !porChave.has(`${f.turnoId}|${f.ordem}`))
  if (novos.length) {
    await tx
      .insert(faixaHorario)
      .values(novos.map((f) => ({ semestreId, turnoId: f.turnoId, ordem: f.ordem, inicio: f.inicio, fim: f.fim })))
      .onConflictDoNothing()
    const depois = await tx
      .select({ id: faixaHorario.id, turnoId: faixaHorario.turnoId, ordem: faixaHorario.ordem })
      .from(faixaHorario)
      .where(eq(faixaHorario.semestreId, semestreId))
    for (const f of depois) porChave.set(`${f.turnoId}|${f.ordem}`, f.id)
  }
  const saida = new Map<string, number>()
  for (const [chave, f] of pedidas) {
    const id = porChave.get(`${f.turnoId}|${f.ordem}`)
    if (id !== undefined) saida.set(chave, id)
  }
  return saida
}

/**
 * Grava uma importação do horário oficial e devolve o número da versão. Reimportar não apaga a versão
 * anterior: cada importação é uma linha nova em `versao_horario` e as aulas apontam para ela.
 */
export async function registrarImportacaoOficial(
  de: Executor,
  usuarioId: number,
  dados: ImportacaoHorario,
): Promise<ResultadoImportacao> {
  if (!dados.aulas.length) throw new TypeError("importação sem aula nenhuma")
  return comAutor(
    de,
    usuarioId,
    async (tx) => {
      const sem = await garantirSemestre(tx, dados)
      const turnos = new Map((await tx.select().from(turno)).map((t) => [t.nome, t.id]))
      const cursos = await garantirCursos(tx, dados)
      const turmas = await garantirTurmas(tx, sem.id, cursos, turnos, dados)
      const disciplinas = await garantirDisciplinas(tx, cursos, dados)
      const docentes = await garantirDocentes(tx, dados)
      const vinculos = await garantirVinculos(tx, turmas, disciplinas, docentes, dados)
      const faixas = await garantirFaixas(tx, sem.id, turnos, dados)

      const [ultima] = await tx
        .select({ numero: versaoHorario.numero })
        .from(versaoHorario)
        .where(eq(versaoHorario.semestreId, sem.id))
        .orderBy(sql`${versaoHorario.numero} desc`)
        .limit(1)
      const numero = (ultima?.numero ?? 0) + 1
      const [versao] = await tx
        .insert(versaoHorario)
        .values({
          semestreId: sem.id,
          numero,
          arquivo: dados.arquivo,
          formato: dados.formato,
          importadaPor: usuarioId,
        })
        .returning()

      const linhas = dados.aulas
        .map((a) => {
          const turmaId = turmas.get(`${a.turma}|${a.turno}`)
          const disciplinaId = disciplinas.get(`${a.cursoSigla}|${a.disciplina}`)
          const disciplinaTurmaId =
            turmaId !== undefined && disciplinaId !== undefined ? vinculos.get(`${turmaId}|${disciplinaId}`) : undefined
          const faixaId = faixas.get(`${a.turno}|${a.ordem}`)
          const dia = DIA_NUMERO[a.dia]
          if (disciplinaTurmaId === undefined || faixaId === undefined || dia === undefined) return null
          return { a, disciplinaTurmaId, faixaId, dia }
        })
        .filter((l): l is { a: AulaImportada; disciplinaTurmaId: number; faixaId: number; dia: number } => l !== null)

      const inseridas = await tx
        .insert(aula)
        .values(
          linhas.map((l) => ({
            disciplinaTurmaId: l.disciplinaTurmaId,
            diaSemana: l.dia,
            laboratorioNoHorario: l.a.laboratorio,
            versaoHorarioId: versao.id,
            vigenteDesde: sem.inicio,
          })),
        )
        .returning({ id: aula.id, disciplinaTurmaId: aula.disciplinaTurmaId, diaSemana: aula.diaSemana })

      // `RETURNING` não garante ordem, então casa pela chave da linha. Duas aulas com a mesma
      // (disciplina_turma, dia) são linhas idênticas — trocar os ids entre elas não muda o estado.
      const filas = new Map<string, number[]>()
      for (const r of inseridas) {
        const chave = `${r.disciplinaTurmaId}|${r.diaSemana}`
        filas.set(chave, [...(filas.get(chave) ?? []), r.id])
      }
      const ligacoes = linhas.map((l) => {
        const chave = `${l.disciplinaTurmaId}|${l.dia}`
        const fila = filas.get(chave)
        const id = fila?.shift()
        return id === undefined ? null : { aulaId: id, faixaHorarioId: l.faixaId }
      })

      await tx.insert(aulaFaixa).values(
        ligacoes.filter((l): l is { aulaId: number; faixaHorarioId: number } => l !== null),
      )

      return {
        versao: numero,
        turmas: new Set(dados.aulas.map((a) => `${a.turma}|${a.turno}`)).size,
        aulas: ligacoes.filter((l) => l !== null).length,
      }
    },
    { detalhe: `Importação do horário oficial ${dados.arquivo}` },
  )
}

export type AulaLidaDoBanco = {
  turma: string
  turno: string
  cursoSigla: string
  cursoNome: string
  nivel: string
  dia: string
  ordem: number
  inicio: string
  fim: string
  disciplina: string
  docente: string | null
  laboratorio: string | null
}

export type HorarioLidoDoBanco = {
  semestre: string
  versao: number | null
  arquivo: string | null
  importadoEm: string | null
  turmas: { codigo: string; turno: string; cursoSigla: string; cursoNome: string; nivel: string }[]
  aulas: AulaLidaDoBanco[]
}

const NIVEL_ROTULO: Record<string, string> = {
  tecnico_integrado: "Técnico integrado",
  subsequente: "Subsequente",
  proeja: "PROEJA",
  superior: "Superior",
}

const NUMERO_DIA: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

/**
 * Lê o horário da versão mais recente do semestre. É o que a aplicação hidrata ao abrir: sem isso, o
 * que foi gravado não aparece em lugar nenhum depois de recarregar.
 */
export async function lerHorarioOficial(de: Executor, semestreCodigo: string): Promise<HorarioLidoDoBanco> {
  const vazio: HorarioLidoDoBanco = {
    semestre: semestreCodigo,
    versao: null,
    arquivo: null,
    importadoEm: null,
    turmas: [],
    aulas: [],
  }
  const [sem] = await db(de).select().from(semestre).where(eq(semestre.codigo, semestreCodigo)).limit(1)
  if (!sem) return vazio
  const [versao] = await db(de)
    .select()
    .from(versaoHorario)
    .where(eq(versaoHorario.semestreId, sem.id))
    .orderBy(sql`${versaoHorario.numero} desc`)
    .limit(1)
  if (!versao) return vazio

  const linhas = await db(de)
    .select({
      turmaId: turma.id,
      disciplinaId: disciplina.id,
      nome: turma.nome,
      turno: turno.nome,
      sigla: curso.sigla,
      cursoNome: curso.nome,
      nivel: curso.nivel,
      dia: aula.diaSemana,
      laboratorio: aula.laboratorioNoHorario,
      ordem: faixaHorario.ordem,
      inicio: faixaHorario.inicio,
      fim: faixaHorario.fim,
      disciplina: disciplina.nome,
    })
    .from(aula)
    .innerJoin(disciplinaTurma, eq(aula.disciplinaTurmaId, disciplinaTurma.id))
    .innerJoin(turma, eq(disciplinaTurma.turmaId, turma.id))
    .innerJoin(disciplina, eq(disciplinaTurma.disciplinaId, disciplina.id))
    .innerJoin(curso, eq(turma.cursoId, curso.id))
    .innerJoin(turno, eq(turma.turnoId, turno.id))
    .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
    .innerJoin(faixaHorario, eq(aulaFaixa.faixaHorarioId, faixaHorario.id))
    .where(eq(aula.versaoHorarioId, versao.id))

  const docentesPorAula = await db(de)
    .select({ turmaId: disciplinaTurma.turmaId, disciplinaId: disciplinaTurma.disciplinaId, nome: docente.nome })
    .from(disciplinaTurmaDocente)
    .innerJoin(disciplinaTurma, eq(disciplinaTurmaDocente.disciplinaTurmaId, disciplinaTurma.id))
    .innerJoin(docente, eq(disciplinaTurmaDocente.docenteId, docente.id))

  const docentesPorPar = new Map<string, string>()
  for (const d of docentesPorAula) docentesPorPar.set(`${d.turmaId}|${d.disciplinaId}`, d.nome)

  const turmas = new Map<string, { codigo: string; turno: string; cursoSigla: string; cursoNome: string; nivel: string }>()
  const aulas: AulaLidaDoBanco[] = []
  for (const l of linhas) {
    const codigo = codigoDaTurma(l.nome)
    turmas.set(`${codigo}|${l.turno}`, {
      codigo,
      turno: l.turno,
      cursoSigla: l.sigla,
      cursoNome: l.cursoNome,
      nivel: NIVEL_ROTULO[l.nivel] ?? l.nivel,
    })
    aulas.push({
      turma: codigo,
      turno: l.turno,
      cursoSigla: l.sigla,
      cursoNome: l.cursoNome,
      nivel: NIVEL_ROTULO[l.nivel] ?? l.nivel,
      dia: NUMERO_DIA[l.dia] ?? "Segunda",
      ordem: l.ordem,
      inicio: String(l.inicio).slice(0, 5),
      fim: String(l.fim).slice(0, 5),
      disciplina: l.disciplina,
      docente: docentesPorPar.get(`${l.turmaId}|${l.disciplinaId}`) ?? null,
      laboratorio: l.laboratorio,
    })
  }
  return {
    semestre: semestreCodigo,
    versao: versao.numero,
    arquivo: versao.arquivo,
    importadoEm: versao.importadaEm instanceof Date ? versao.importadaEm.toISOString() : String(versao.importadaEm),
    turmas: [...turmas.values()],
    aulas,
  }
}

export type VersaoLidaDoBanco = {
  numero: number
  arquivo: string
  formato: "pdf" | "planilha"
  em: string
  por: string
}

/**
 * Histórico de importações do semestre, na ordem que a tela mostra (mais nova primeiro). O histórico é
 * do banco: enquanto ele veio do fixture, a tela podia dizer "versão 1 = tal PDF" para um PDF que
 * ninguém importou, contradizendo as turmas que estavam gravadas.
 */
export async function listarVersoesDoHorario(de: Executor, semestreCodigo: string): Promise<VersaoLidaDoBanco[]> {
  const [sem] = await db(de).select().from(semestre).where(eq(semestre.codigo, semestreCodigo)).limit(1)
  if (!sem) return []
  const linhas = await db(de)
    .select({
      numero: versaoHorario.numero,
      arquivo: versaoHorario.arquivo,
      formato: versaoHorario.formato,
      em: versaoHorario.importadaEm,
      por: usuario.nome,
    })
    .from(versaoHorario)
    .innerJoin(usuario, eq(versaoHorario.importadaPor, usuario.id))
    .where(eq(versaoHorario.semestreId, sem.id))
    .orderBy(sql`${versaoHorario.numero} desc`)
  return linhas.map((l) => ({
    numero: l.numero,
    arquivo: l.arquivo,
    formato: l.formato,
    em: l.em instanceof Date ? l.em.toISOString() : String(l.em),
    por: l.por,
  }))
}

function db(de: Executor) {
  return de as unknown as Transacao
}
