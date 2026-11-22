/**
 * Semente de demonstração (plano do banco, fase 6): os dados de exemplo do
 * protótipo, para desenvolvimento e testes de tela. Nunca para a implantação.
 *
 * Cada coleção do `dados.js` vira linhas das tabelas, gravadas pelas regras
 * reais: `comAutor` com o administrador como autor, as restrições do banco e,
 * nas reservas, a trava das salas e a conferência de conflito.
 *
 * Como a grade vira aulas:
 * - cada sequência de faixas seguidas com a mesma disciplina, no mesmo dia, é uma aula;
 * - a aula vai para a sala de referência da turma (`sala_referencia`), para o
 *   laboratório indicado (`horario_oficial`, dois na turma dividida) ou fica sem
 *   sala (disciplina fora da sala, turma sem sala de referência);
 * - as aulas sem sala do protótipo (contraturno, reoferta, conflito com a nova
 *   versão do horário) entram como aulas sem alocação.
 */
import { count } from "drizzle-orm"

import * as s from "../schema"
import { comAutor, conferirConflito, travarSalas } from "../transaction"
import type { Executor, Transacao } from "../types"
import { desativarUsuario, incluirUsuario } from "../users"
import { type AulaDaGrade, type DadosDoPrototipo, lerDadosDoPrototipo, type TurnoDoPrototipo } from "./prototype"
import { gravarPapeisDeReferencia } from "./reference"

/** A semente foi recusada por uma condição do banco, como já ter dados. */
export class SementeRecusada extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = "SementeRecusada"
  }
}

/** O semestre de trabalho do protótipo, onde ficam turmas, aulas, reservas e eventualidades. */
export const SEMESTRE_DA_DEMONSTRACAO = "2026.1"
/** Primeiro dia de aula do semestre de trabalho, início da vigência das aulas e alocações. */
export const INICIO_DAS_AULAS = "2026-02-09"

const TURNO_ID: Record<TurnoDoPrototipo, number> = { manha: 1, tarde: 2, noite: 3 }
const SITUACAO_DO_SEMESTRE: Record<string, (typeof s.semestreSituacao.enumValues)[number]> = {
  "Em preparação": "em_preparacao",
  "Semestre de trabalho": "de_trabalho",
  Encerrado: "encerrado",
}
const FINALIDADE: Record<string, (typeof s.finalidade.enumValues)[number]> = {
  Evento: "evento",
  Reposição: "reposicao",
  "Aula extra": "aula_extra",
  Outra: "outra",
}
/** A turma de origem da 912C, que o protótipo põe em `complementos.js`. */
const ORIGENS: Record<string, { aprovados: number; repetentes: number }> = { "912c": { aprovados: 30, repetentes: 5 } }

/** "02/03/2026" para "2026-03-02". */
export function dataIso(br: string) {
  const [dia, mes, ano] = br.split("/")
  return `${ano}-${mes}-${dia}`
}

/** "7h50" para "07:50". */
function hora(texto: string) {
  const [h, m] = texto.split("h")
  return `${h.padStart(2, "0")}:${m}`
}

/** Dia da semana da data, de 1 (segunda) a 7 (domingo). */
export function diaDaSemana(iso: string) {
  const dia = new Date(`${iso}T12:00:00Z`).getUTCDay()
  return dia === 0 ? 7 : dia
}

function somarDias(iso: string, dias: number) {
  const data = new Date(`${iso}T12:00:00Z`)
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

/** Momento ao meio-dia, no fuso do campus, para as colunas `timestamptz` de exemplo. */
function meioDia(iso: string) {
  return new Date(`${iso}T12:00:00-03:00`)
}

/** Sequências de faixas seguidas com a mesma disciplina, num dia da grade. */
function aulasDoDia(dia: AulaDaGrade[]) {
  const aulas: { aula: AulaDaGrade; faixas: number[] }[] = []
  dia.forEach((aula, faixa) => {
    if (aula.vaga || !aula.disc) return
    const anterior = aulas.at(-1)
    if (anterior && anterior.aula.disc === aula.disc && anterior.faixas.at(-1) === faixa - 1) anterior.faixas.push(faixa)
    else aulas.push({ aula, faixas: [faixa] })
  })
  return aulas
}

function docentesDe(texto: string | undefined) {
  return (texto ?? "").split(" e ").map((n) => n.trim()).filter(Boolean)
}

/** A disciplina de "A Física saiu das quartas...", sem expressão regular (que voltaria atrás a cada letra). */
function disciplinaQueSaiu(descricao: string) {
  const inicio = descricao.indexOf("A ")
  const fim = inicio < 0 ? -1 : descricao.indexOf(" saiu", inicio + 2)
  return fim < 0 ? undefined : descricao.slice(inicio + 2, fim)
}

export interface OpcoesDaDemonstracao {
  /** Os dados do protótipo; sem eles, lê o JSON do pacote. */
  dados?: DadosDoPrototipo
  /** Senha dos usuários de exemplo. Sem ela, nenhum usuário de exemplo é criado. */
  senhaDosUsuarios?: string
}

export interface ResultadoDaDemonstracao {
  contagens: Record<string, number>
  avisos: string[]
}

/**
 * Grava os dados de exemplo do protótipo. O autor é um usuário que já existe,
 * normalmente o administrador inicial. Recusa um banco que já tenha semestres,
 * para não misturar a demonstração com dados de verdade.
 */
export async function semearDemonstracao(
  db: Executor,
  autorId: number,
  opcoes: OpcoesDaDemonstracao = {},
): Promise<ResultadoDaDemonstracao> {
  const D = opcoes.dados ?? lerDadosDoPrototipo()
  const avisos: string[] = []

  const [{ semestres }] = await db.select({ semestres: count() }).from(s.semestre)
  if (semestres > 0) {
    throw new SementeRecusada("O banco já tem semestres. A semente de demonstração só roda num banco sem dados acadêmicos.")
  }

  // Papéis de referência e usuários de exemplo, antes do resto: as versões do mapa citam quem divulgou.
  const papeis = await comAutor(db, autorId, (tx) => gravarPapeisDeReferencia(tx))
  const usuarios = await gravarUsuariosDeExemplo(db, autorId, D, papeis, opcoes.senhaDosUsuarios, avisos)

  await comAutor(db, autorId, (tx) => gravarDadosAcademicos(tx, autorId, D, usuarios, avisos), {
    detalhe: "Semente de demonstração",
  })

  // Usuários inativos por último: desativar exige autor e encerra sessões.
  for (const exemplo of D.usuarios.filter((u) => !u.ativo)) {
    const id = usuarios.get(exemplo.nome)
    if (id && id !== autorId) await desativarUsuario(db, autorId, id)
  }

  return { contagens: await contar(db), avisos }
}

async function gravarUsuariosDeExemplo(
  db: Executor,
  autorId: number,
  D: DadosDoPrototipo,
  papeis: Map<string, number>,
  senha: string | undefined,
  avisos: string[],
) {
  const existentes = await db.select({ id: s.usuario.id, nome: s.usuario.nome, login: s.usuario.login }).from(s.usuario)
  const porNome = new Map(existentes.map((u) => [u.nome, u.id]))
  const logins = new Set(existentes.map((u) => u.login))

  for (const exemplo of D.usuarios) {
    if (logins.has(exemplo.login)) continue
    if (!senha) {
      avisos.push(`Usuário de exemplo ${exemplo.login} não criado: informe a senha dos usuários de exemplo.`)
      continue
    }
    const novo = await incluirUsuario(db, autorId, {
      nome: exemplo.nome,
      login: exemplo.login,
      email: `${exemplo.login}@ifal.edu.br`,
      ramal: exemplo.ramal,
      senha,
      papelIds: exemplo.papeis.map((nome) => papeis.get(nome)).filter((id): id is number => id !== undefined),
    })
    porNome.set(novo.nome, novo.id)
  }
  return porNome
}

async function gravarDadosAcademicos(
  tx: Transacao,
  autorId: number,
  D: DadosDoPrototipo,
  usuarios: Map<string, number>,
  avisos: string[],
) {
  // --- Tempo -------------------------------------------------------------
  const semestres = new Map<string, number>()
  for (const sem of D.semestres) {
    const [novo] = await tx
      .insert(s.semestre)
      .values({
        codigo: sem.codigo,
        inicio: dataIso(sem.inicio),
        fim: dataIso(sem.fim),
        situacao: SITUACAO_DO_SEMESTRE[sem.situacao],
      })
      .returning({ id: s.semestre.id })
    semestres.set(sem.codigo, novo.id)
  }
  const trabalho = semestres.get(SEMESTRE_DA_DEMONSTRACAO)!

  // Ano letivo do técnico: cada par "2025.1/2025.2" citado por algum semestre.
  const anos = new Set(D.semestres.map((sem) => sem.ano).filter((a): a is string => !!a))
  for (const ano of anos) {
    const [primeiro, segundo] = ano.split("/").map((codigo) => semestres.get(codigo))
    if (primeiro && segundo) await tx.insert(s.anoLetivoTecnico).values({ primeiroSemestreId: primeiro, segundoSemestreId: segundo })
    else avisos.push(`Ano letivo do técnico ${ano} sem os dois semestres.`)
  }

  const faixas = new Map<string, number>()
  for (const [codigo, semestreId] of semestres) {
    for (const turno of Object.keys(D.TURNOS) as TurnoDoPrototipo[]) {
      for (const [ordem, [inicio, fim]] of D.TURNOS[turno].faixas.entries()) {
        const [nova] = await tx
          .insert(s.faixaHorario)
          .values({ semestreId, turnoId: TURNO_ID[turno], ordem: ordem + 1, inicio: hora(inicio), fim: hora(fim) })
          .returning({ id: s.faixaHorario.id })
        faixas.set(`${codigo}|${turno}|${ordem}`, nova.id)
      }
    }
  }
  const faixa = (turno: TurnoDoPrototipo, ordem: number) => faixas.get(`${SEMESTRE_DA_DEMONSTRACAO}|${turno}|${ordem}`)!

  if (D.diasSemAula.length) {
    await tx.insert(s.diaSemAula).values(D.diasSemAula.map((d) => ({ semestreId: trabalho, data: d.data, motivo: d.motivo })))
  }

  // --- Campus e vistoria -------------------------------------------------
  const blocos = new Map<string, number>()
  for (const bloco of D.blocos) {
    const [novo] = await tx.insert(s.bloco).values({ sigla: bloco.id, nome: bloco.nome }).returning({ id: s.bloco.id })
    blocos.set(bloco.id, novo.id)
  }

  const itens = new Map<string, number>()
  const nomesDosItens = [
    ...D.itensVistoria,
    ...D.salas.flatMap((sala) => Object.keys(sala.itens).map((nome) => ({ nome, ativo: true }))),
  ]
  for (const item of nomesDosItens) {
    if (itens.has(item.nome)) continue
    const [novo] = await tx
      .insert(s.itemVistoria)
      .values({ nome: item.nome, noFormulario: item.ativo, ordem: itens.size + 1 })
      .returning({ id: s.itemVistoria.id })
    itens.set(item.nome, novo.id)
  }

  const salas = new Map<string, number>()
  for (const sala of D.salas) {
    const andar = sala.codigo.split("-")[1]
    const [nova] = await tx
      .insert(s.sala)
      .values({
        blocoId: blocos.get(sala.bloco)!,
        codigo: sala.codigo,
        andar: andar === "T" ? 0 : Number(andar),
        tipo: sala.tipo === "Laboratório" ? "laboratorio" : "convencional",
        nomeNoHorario: sala.lab ?? null,
        situacao: sala.situacao === "Desativada" ? "desativada" : "ativa",
      })
      .returning({ id: s.sala.id })
    salas.set(sala.codigo, nova.id)

    // Vistoria concluída no semestre de trabalho: dá a capacidade (RN09). Sem ela, a capacidade é desconhecida.
    if (sala.vistoria && sala.cadeiras != null) {
      const data = dataIso(sala.vistoria)
      const [vistoria] = await tx
        .insert(s.vistoria)
        .values({
          salaId: nova.id,
          semestreId: trabalho,
          situacao: "concluida",
          data,
          cadeirasPresentes: sala.cadeiras,
          concluidaEm: meioDia(data),
        })
        .returning({ id: s.vistoria.id })
      await tx.insert(s.itemVistoriado).values(
        Object.entries(sala.itens).map(([nome, [quantidade, funciona]]) => ({
          vistoriaId: vistoria.id,
          itemVistoriaId: itens.get(nome)!,
          totalPresente: quantidade,
          comProblema: funciona ? 0 : quantidade,
          problema: funciona ? null : "Não funciona.",
        })),
      )
    }
    if (sala.indisponivel) {
      await tx.insert(s.indisponibilidadeSala).values({
        salaId: nova.id,
        de: dataIso(sala.indisponivel.de),
        ate: dataIso(sala.indisponivel.ate),
        motivo: sala.indisponivel.motivo,
      })
    }
  }
  const nomeNoHorario = new Map(D.salas.filter((sala) => sala.lab).map((sala) => [sala.codigo, sala.lab!]))

  // --- Estrutura acadêmica -----------------------------------------------
  const cursos = new Map<string, number>()
  for (const curso of D.cursos) {
    const [novo] = await tx
      .insert(s.curso)
      .values({
        sigla: curso.id,
        nome: curso.nome,
        nivel: curso.nivel === "Técnico" ? "tecnico_integrado" : "superior",
        blocoReferenciaId: curso.bloco ? blocos.get(curso.bloco)! : null,
      })
      .returning({ id: s.curso.id })
    cursos.set(curso.id, novo.id)
  }

  if (D.disciplinasFora.length) {
    await tx.insert(s.disciplinaForaDaSala).values(D.disciplinasFora.map((nome) => ({ nome })))
  }

  // Reofertas: o protótipo não diz o curso; fica o primeiro curso cujas turmas têm a disciplina.
  const reofertas = D.aulasSemSala.filter((a) => !a.turma)
  const cursoDaDisciplina = (disc: string) =>
    D.turmas.find((t) => t.grade.some((dia) => dia.some((a) => a.disc === disc)))?.curso ?? D.cursos[0].id

  // Disciplinas de cada curso: as da grade e as das aulas sem sala.
  const disciplinasDoCurso = new Map<string, Set<string>>()
  const anotar = (curso: string, disc: string) => {
    if (!disciplinasDoCurso.has(curso)) disciplinasDoCurso.set(curso, new Set())
    disciplinasDoCurso.get(curso)!.add(disc)
  }
  for (const t of D.turmas) for (const dia of t.grade) for (const a of dia) if (a.disc && !a.vaga) anotar(t.curso, a.disc)
  for (const a of D.aulasSemSala) {
    anotar(a.turma ? D.turmas.find((t) => t.id === a.turma)!.curso : cursoDaDisciplina(a.disc), a.disc)
  }
  const disciplinas = new Map<string, number>()
  for (const [curso, nomes] of disciplinasDoCurso) {
    for (const nome of nomes) {
      const [nova] = await tx
        .insert(s.disciplina)
        .values({ cursoId: cursos.get(curso)!, nome })
        .returning({ id: s.disciplina.id })
      disciplinas.set(`${curso}|${nome}`, nova.id)
    }
  }

  const docentes = new Map<string, number>()
  const nomesDosDocentes = new Set(D.turmas.flatMap((t) => t.grade.flatMap((dia) => dia.flatMap((a) => docentesDe(a.docente)))))
  for (const nome of nomesDosDocentes) {
    const [novo] = await tx.insert(s.docente).values({ nome }).returning({ id: s.docente.id })
    docentes.set(nome, novo.id)
  }

  let versaoAtual = 0
  for (let numero = 1; numero <= D.horarioVersao; numero++) {
    const [versao] = await tx
      .insert(s.versaoHorario)
      .values({
        semestreId: trabalho,
        numero,
        // Um PDF só, com uma página por turma, publicado pelo D.E (RF020), como no protótipo.
        arquivo: numero === 1 ? "horario_oficial_2026.1-2026.2.pdf" : `horario_oficial_2026.1-2026.2_v${numero}.pdf`,
        formato: "pdf",
        importadaEm: meioDia(numero === 1 ? "2026-02-05" : "2026-03-03"),
        importadaPor: (numero === 1 ? usuarios.get("Paulo Henrique Lima") : usuarios.get("Marina Costa")) ?? autorId,
      })
      .returning({ id: s.versaoHorario.id })
    versaoAtual = versao.id
  }

  const turmas = new Map<string, { id: number; curso: string; turno: TurnoDoPrototipo; sala: string | null }>()
  for (const t of D.turmas) {
    const origem = ORIGENS[t.id]
    const [nova] = await tx
      .insert(s.turma)
      .values({
        semestreId: trabalho,
        cursoId: cursos.get(t.curso)!,
        turnoId: TURNO_ID[t.turno],
        nome: t.nome,
        origemCadastro: "horario_oficial",
        deIngresso: t.ingresso,
        vagasOfertadas: t.vagas ?? null,
        aprovadosTurmaOrigem: origem?.aprovados ?? null,
        repetentesNoAno: origem?.repetentes ?? null,
        estimativaAlunos: t.estimativa,
        salaReferenciaId: t.sala ? salas.get(t.sala)! : null,
      })
      .returning({ id: s.turma.id })
    // A sala de referência vale desde o início das aulas, como as alocações abaixo.
    if (t.sala) {
      await tx.insert(s.turmaSalaReferencia).values({ turmaId: nova.id, salaId: salas.get(t.sala)!, vigenteDesde: INICIO_DAS_AULAS })
    }
    turmas.set(t.id, { id: nova.id, curso: t.curso, turno: t.turno, sala: t.sala })
  }
  for (const r of reofertas) {
    const curso = cursoDaDisciplina(r.disc)
    const [nova] = await tx
      .insert(s.turma)
      .values({
        semestreId: trabalho,
        cursoId: cursos.get(curso)!,
        turnoId: TURNO_ID[r.turno],
        nome: r.nome ?? `Reoferta de ${r.disc}`,
        origemCadastro: "manual",
        reoferta: true,
        estimativaAlunos: r.qtd ?? null,
      })
      .returning({ id: s.turma.id })
    turmas.set(r.id, { id: nova.id, curso, turno: r.turno, sala: null })
  }

  const disciplinasDaTurma = new Map<string, number>()
  const disciplinaDaTurma = async (turmaChave: string, disc: string, docentesDaAula: string[]) => {
    const chave = `${turmaChave}|${disc}`
    let id = disciplinasDaTurma.get(chave)
    if (id === undefined) {
      const t = turmas.get(turmaChave)!
      const qtd = D.turmas.find((x) => x.id === turmaChave)?.qtdDisciplina[disc] ?? null
      const [nova] = await tx
        .insert(s.disciplinaTurma)
        .values({ turmaId: t.id, disciplinaId: disciplinas.get(`${t.curso}|${disc}`)!, quantidadeAlunos: qtd })
        .returning({ id: s.disciplinaTurma.id })
      id = nova.id
      disciplinasDaTurma.set(chave, id)
    }
    for (const nome of docentesDaAula) {
      await tx
        .insert(s.disciplinaTurmaDocente)
        .values({ disciplinaTurmaId: id, docenteId: docentes.get(nome)! })
        .onConflictDoNothing()
    }
    return id
  }

  // Aulas da grade: guarda qual disciplina da turma está em cada dia e faixa, para as eventualidades.
  const naGrade = new Map<string, number>()
  const alocar = (aulaId: number, sala: string, origem: "sala_referencia" | "horario_oficial") =>
    tx.insert(s.alocacao).values({
      aulaId,
      salaId: salas.get(sala)!,
      origem,
      vigenteDesde: INICIO_DAS_AULAS,
      confirmadaPor: autorId,
    })

  for (const t of D.turmas) {
    const turma = turmas.get(t.id)!
    for (const [dia, faixasDoDia] of t.grade.entries()) {
      for (const { aula, faixas: ordens } of aulasDoDia(faixasDoDia)) {
        const dtId = await disciplinaDaTurma(t.id, aula.disc!, docentesDe(aula.docente))
        const laboratorios = [aula.lab, aula.lab2].filter((l): l is string => !!l)
        const [nova] = await tx
          .insert(s.aula)
          .values({
            disciplinaTurmaId: dtId,
            diaSemana: dia + 1,
            laboratorioNoHorario: laboratorios.length ? laboratorios.map((l) => nomeNoHorario.get(l) ?? l).join(" / ") : null,
            versaoHorarioId: versaoAtual,
            vigenteDesde: INICIO_DAS_AULAS,
          })
          .returning({ id: s.aula.id })
        await tx.insert(s.aulaFaixa).values(ordens.map((o) => ({ aulaId: nova.id, faixaHorarioId: faixa(turma.turno, o) })))
        for (const o of ordens) naGrade.set(`${t.id}|${dia}|${o}`, dtId)

        if (laboratorios.length) for (const lab of laboratorios) await alocar(nova.id, lab, "horario_oficial")
        else if (!aula.fora && turma.sala) await alocar(nova.id, turma.sala, "sala_referencia")
      }
    }
  }

  for (const a of D.aulasSemSala) {
    const chave = a.turma ?? a.id
    const dtId = await disciplinaDaTurma(chave, a.disc, [])
    const [nova] = await tx
      .insert(s.aula)
      .values({ disciplinaTurmaId: dtId, diaSemana: a.dia + 1, versaoHorarioId: versaoAtual, vigenteDesde: INICIO_DAS_AULAS })
      .returning({ id: s.aula.id })
    await tx.insert(s.aulaFaixa).values(a.faixas.map((o) => ({ aulaId: nova.id, faixaHorarioId: faixa(a.turno, o) })))
  }

  // --- Usos do semestre --------------------------------------------------
  if (D.usosFixos.length) {
    await tx.insert(s.usoFixo).values(
      D.usosFixos.map((u) => ({ semestreId: trabalho, salaId: salas.get(u.sala)!, turnoId: TURNO_ID[u.turno], atividade: u.atividade })),
    )
  }
  if (D.destinacoes.length) {
    await tx.insert(s.destinacao).values(
      D.destinacoes.map((d) => ({ semestreId: trabalho, salaId: salas.get(d.sala)!, turnoId: TURNO_ID[d.turno], cursoId: cursos.get(d.curso)! })),
    )
  }

  // --- Eventualidades --------------------------------------------------------
  // Antes das reservas: uma reserva pode usar a sala que a turma fora deixou livre (r14 e e3).
  const aulaQueNaoOcorre = async (turmaChave: string, data: string, turno: TurnoDoPrototipo, ordens: number[], motivo: string, disc?: string) => {
    const dia = diaDaSemana(data) - 1
    const porDisciplina = new Map<number, number[]>()
    for (const o of ordens) {
      const dtId = disc ? disciplinasDaTurma.get(`${turmaChave}|${disc}`) : naGrade.get(`${turmaChave}|${dia}|${o}`)
      if (dtId === undefined) {
        avisos.push(`Sem aula da turma ${turmaChave} em ${data}, faixa ${o + 1}: eventualidade ignorada.`)
        continue
      }
      porDisciplina.set(dtId, [...(porDisciplina.get(dtId) ?? []), o])
    }
    for (const [dtId, faixasDaAula] of porDisciplina) {
      const [nova] = await tx
        .insert(s.eventualidade)
        .values({ semestreId: trabalho, tipo: "aula_nao_ocorre", motivo, data, disciplinaTurmaId: dtId, registradaPor: autorId })
        .returning({ id: s.eventualidade.id })
      await tx.insert(s.eventualidadeOcorrencia).values(
        faixasDaAula.map((o) => ({ eventualidadeId: nova.id, faixaHorarioId: faixa(turno, o), disciplinaTurmaId: dtId, data, situacao: "ativa" as const })),
      )
    }
  }

  for (const e of D.excecoes) {
    const turma = turmas.get(e.turma)!
    if (e.tipo === "Turma fora numa data") {
      await tx.insert(s.eventualidade).values({
        semestreId: trabalho,
        tipo: "turma_fora",
        motivo: e.motivo,
        data: e.data,
        turmaId: turma.id,
        turnoId: TURNO_ID[turma.turno],
        registradaPor: autorId,
      })
    } else {
      await aulaQueNaoOcorre(e.turma, e.data, e.turno ?? turma.turno, e.faixasIdx ?? [], e.motivo)
    }
  }
  // Eventualidade cuja aula saiu do horário: a disciplina vem da descrição ("A Física saiu...").
  for (const o of D.eventualidadesOrfas) {
    const disc = disciplinaQueSaiu(o.descricao)
    if (!disc || !disciplinasDaTurma.has(`${o.turma}|${disc}`)) {
      avisos.push(`Eventualidade ${o.id} sem disciplina reconhecida: ignorada.`)
      continue
    }
    const motivo = o.descricao.match(/\(([^)]+)\)/)?.[1] ?? o.tipo
    await aulaQueNaoOcorre(o.turma, o.data, o.turno, [o.faixa], motivo[0].toUpperCase() + motivo.slice(1), disc)
  }

  // --- Reservas ------------------------------------------------------------
  for (const r of D.reservas) {
    const [nome, vinculo] = r.responsavel.includes(", ") ? r.responsavel.split(", ") : [r.responsavel, "setor do campus"]
    const ids = r.faixas.map((o) => faixa(r.turno, o))
    const cancelada = r.situacao === "Cancelada"

    // A série "Toda quarta até 13/05" vira uma reserva recorrente, com uma reserva por semana.
    let datas = [r.data]
    let recorrenteId: number | null = null
    const ate = r.serie?.match(/até (\d{2})\/(\d{2})/)
    if (ate) {
      const fim = `${r.data.slice(0, 4)}-${ate[2]}-${ate[1]}`
      datas = []
      for (let d = r.data; d <= fim; d = somarDias(d, 7)) datas.push(d)
      const [serie] = await tx
        .insert(s.reservaRecorrente)
        .values({ tipo: "toda_semana", diaSemana: diaDaSemana(r.data), de: r.data, ate: fim })
        .returning({ id: s.reservaRecorrente.id })
      recorrenteId = serie.id
    }

    for (const data of datas) {
      const salaId = salas.get(r.sala)!
      if (!cancelada) {
        // As reservas da demonstração passam pela mesma conferência da tela (RN31).
        await travarSalas(tx, [salaId])
        await conferirConflito(tx, { salaId, data, faixaIds: ids })
      }
      const [nova] = await tx
        .insert(s.reserva)
        .values({
          semestreId: trabalho,
          salaId,
          data,
          responsavelNome: nome,
          responsavelVinculo: vinculo,
          finalidade: FINALIDADE[r.finalidade],
          participantesPrevistos: r.participantes,
          reservaRecorrenteId: recorrenteId,
          situacao: cancelada ? "cancelada" : "ativa",
          motivoCancelamento: cancelada ? (r.motivo ?? "Cancelada.") : null,
          canceladaEm: cancelada ? meioDia(somarDias(data, -1)) : null,
          canceladaPor: cancelada ? autorId : null,
        })
        .returning({ id: s.reserva.id })
      await tx.insert(s.reservaFaixa).values(
        ids.map((faixaHorarioId) => ({
          reservaId: nova.id,
          faixaHorarioId,
          salaId,
          data,
          situacao: cancelada ? ("cancelada" as const) : ("ativa" as const),
        })),
      )
    }
  }

  // --- Divulgação ------------------------------------------------------------
  // O protótipo só guarda a lista de mudanças de cada versão, não o mapa inteiro: as versões entram sem itens.
  for (const v of [...D.versoesMapa].sort((a, b) => a.versao - b.versao)) {
    await tx.insert(s.versaoMapa).values({
      semestreId: trabalho,
      numero: v.versao,
      divulgadaEm: meioDia(dataIso(v.data)),
      divulgadaPor: usuarios.get(v.por) ?? autorId,
    })
  }

  await tx.update(s.configuracao).set({ limiteSobraCadeiras: D.limiteSobra })
}

/** Quantas linhas cada tabela de negócio tem, para o resumo da semente. */
async function contar(db: Executor) {
  const tabelas = {
    semestres: s.semestre,
    faixas: s.faixaHorario,
    blocos: s.bloco,
    salas: s.sala,
    vistorias: s.vistoria,
    cursos: s.curso,
    disciplinas: s.disciplina,
    docentes: s.docente,
    turmas: s.turma,
    aulas: s.aula,
    alocacoes: s.alocacao,
    usosFixos: s.usoFixo,
    destinacoes: s.destinacao,
    reservas: s.reserva,
    eventualidades: s.eventualidade,
    usuarios: s.usuario,
    papeis: s.papel,
  }
  const contagens: Record<string, number> = {}
  for (const [nome, tabela] of Object.entries(tabelas)) {
    const [{ total }] = await db.select({ total: count() }).from(tabela)
    contagens[nome] = total
  }
  return contagens
}
