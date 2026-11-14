"use client"

import { useSyncExternalStore } from "react"

import {
  chaveFaixa,
  conferirAula,
  faixasDaDisciplina,
  localDaCelula,
  type PropostaAula,
} from "./lesson-editor"
import {
  gradeDaTurma,
  quantidadeDaDisciplina,
} from "./detail-logic"
import { turmas as turmasDoFixture, type AulaManual, type Turma, type Turno } from "./classes-data"
import type { Dia } from "./detail-data"

/**
 * Estado de turmas da aba aberta. O fixture é o ponto de partida; o que a pessoa
 * faz nesta sessão — dar sala a uma turma, trocar a sala — vive aqui e aparece
 * em toda tela que ler a loja. Recarregar a página volta ao fixture: não existe
 * backend, e fingir persistência seria pior que dizer o que é.
 */

type Estado = {
  turmas: Turma[]
  /** Recado da última ação, mostrado uma vez na tela que recebe a pessoa. */
  aviso: string | null
}

const inicial: Estado = { turmas: turmasDoFixture, aviso: null }

let estado: Estado = inicial
const inscritos = new Set<() => void>()

function publicar(proximo: Estado) {
  estado = proximo
  inscritos.forEach((avisa) => avisa())
}

function assinar(avisa: () => void) {
  inscritos.add(avisa)
  return () => void inscritos.delete(avisa)
}

function pegar() {
  return estado
}

/** Na servidor o estado é sempre o fixture — é o que sai no HTML prerenderizado. */
function pegarServidor() {
  return inicial
}

export function useTurmas(): Turma[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).turmas
}

export function useAviso(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

/** O recado atual, fora do React — para quem precisa ler sem estar numa tela. */
export function avisoAtual(): string | null {
  return estado.aviso
}

/** As turmas como estão agora, fora do React — para quem valida uma planilha. */
export function turmasAtuais(): Turma[] {
  return estado.turmas
}

function substituirTurma(turmaId: string, nova: Turma, aviso: string) {
  publicar({
    turmas: estado.turmas.map((t) => (t.id === turmaId ? nova : t)),
    aviso,
  })
}

export function turmaPorId(id: string): Turma | undefined {
  return estado.turmas.find((t) => t.id === id)
}

/**
 * Devolve ao fixture e limpa o recado. Existe porque o estado é da aba aberta:
 * sem isto, uma troca feita num teste mudaria o teste seguinte.
 */
export function resetarTurmas() {
  publicar(inicial)
}

export function limparAviso() {
  if (estado.aviso !== null) publicar({ ...estado, aviso: null })
}

/**
 * Dá (ou troca) a sala de referência da turma e diz o que aconteceu. Cadeiras
 * não se guardam aqui: vêm do cadastro da sala nova.
 */
export function definirSala(turmaId: string, sala: string, aPartirDe: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const nova: Turma = {
    ...atual,
    sala,
    salaAnterior: atual.sala ?? undefined,
  }

  const antes = atual.sala
  substituirTurma(
    turmaId,
    nova,
    antes
      ? `${atual.codigo} na ${sala} a partir de ${aPartirDe}. Antes disso, continua na ${antes}.`
      : `${atual.codigo} na ${sala} a partir de ${aPartirDe}.`,
  )
  return true
}

/** "quinta-feira, 6ª aula da noite" — como a própria tela escreve um horário. */
function quandoAula(proposta: PropostaAula): string {
  const faixas = proposta.faixas.map((f) => `${f}ª`).join(" e ")
  return `${proposta.dia.toLowerCase()}-feira, ${faixas} aula da ${proposta.turno.toLowerCase()}`
}

/**
 * Escreve a aula na grade da turma. A conferência decide onde ela para: na
 * grade do turno, ou na lista de aulas sem sala quando é de contraturno ou a
 * sala já estava tomada naquela faixa. Recusa sem escrever quando a turma já
 * ocupa aquele horário.
 */
export function salvarAula(turmaId: string, proposta: PropostaAula): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const { bloqueio, destino } = conferirAula({
    turma: atual,
    turmas: estado.turmas,
    proposta,
  })
  if (bloqueio) return false

  const quando = quandoAula(proposta)
  const aula = {
    disciplina: proposta.disciplina.trim(),
    docente: proposta.docente.trim(),
    alunos: proposta.alunos,
    local: proposta.local,
  }

  if (destino === "sem-sala") {
    substituirTurma(
      turmaId,
      {
        ...atual,
        aulasSemSala: [
          ...(atual.aulasSemSala ?? []),
          {
            id: `aula-${turmaId}-${(atual.aulasSemSala?.length ?? 0) + 1}`,
            disciplina: aula.disciplina,
            quando,
            motivo:
              proposta.turno !== atual.turno
                ? "Contraturno"
                : "Sala ocupada na inclusão manual",
            turno: proposta.turno,
            dia: proposta.dia,
            faixas: proposta.faixas,
            alunos: proposta.alunos ?? atual.alunos ?? null,
          },
        ],
      },
      `${aula.disciplina} entrou como aula sem sala (${quando}). Ela está em Aulas sem sala e em pendências.`,
    )
    return true
  }

  substituirTurma(
    turmaId,
    {
      ...atual,
      gradeEditada: {
        ...(atual.gradeEditada ?? {}),
        ...Object.fromEntries(
          proposta.faixas.map((faixa) => [chaveFaixa(proposta.dia, faixa), aula]),
        ),
      },
    },
    proposta.substituindo
      ? `${aula.disciplina} alterada — ${quando}.`
      : `${aula.disciplina} incluída na grade da ${atual.codigo} (${quando}).`,
  )
  return true
}

/** Tira a aula da faixa: o horário não some, fica como aula vaga. */
export function excluirAula(turmaId: string, chave: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  substituirTurma(
    turmaId,
    { ...atual, gradeEditada: { ...(atual.gradeEditada ?? {}), [chave]: null } },
    "Aula excluída. A faixa de horário ficou como aula vaga.",
  )
  return true
}

/**
 * Diz quantos alunos a turma deve ter. É o número que a sala tem de sentar, não
 * uma contagem fechada de matrícula — por isso continua se chamando estimativa.
 */
export function definirEstimativa(turmaId: string, alunos: number): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false
  if (!Number.isFinite(alunos) || alunos <= 0) return false

  substituirTurma(
    turmaId,
    { ...atual, alunos },
    `${atual.codigo}: ${alunos} alunos considerados para a sala de referência.`,
  )
  return true
}

/**
 * Sala e quantidade só desta disciplina. "referencia" devolve a disciplina ao
 * grupo: o ajuste deixa de existir em vez de guardar a sala de novo.
 */
export function ajustarSalaDaDisciplina(
  turmaId: string,
  disciplina: string,
  { sala, alunos }: { sala: string; alunos: number | null },
): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const ajustes = { ...(atual.ajustes ?? {}) }
  if (sala === "referencia" || sala === atual.sala) delete ajustes[disciplina]
  else ajustes[disciplina] = sala

  const qtdDisciplina = { ...(atual.qtdDisciplina ?? {}) }
  if (alunos == null || alunos === atual.alunos) delete qtdDisciplina[disciplina]
  else qtdDisciplina[disciplina] = alunos

  substituirTurma(
    turmaId,
    { ...atual, ajustes, qtdDisciplina },
    `${disciplina} passa a usar ${ajustes[disciplina] ?? atual.sala ?? "a sala de referência"}.`,
  )
  return true
}

/**
 * Muda a chave de um mapa da turma. Com o nome igual o ajuste fica onde está —
 * trocar só o docente não pode apagar a sala que a disciplina já usa.
 * Chamar com `para` vazio é como a exclusão descarta a chave.
 */
function renomear<V>(
  map: Record<string, V> | undefined,
  de: string,
  para: string,
): Record<string, V> | undefined {
  if (!map || para === de || !(de in map)) return map
  const proximo = { ...map }
  const valor = proximo[de]
  delete proximo[de]
  proximo[para] = valor
  return proximo
}

/**
 * Renomeia uma disciplina e troca o docente dela em todas as faixas onde ela
 * aparece. O que foi escrito por disciplina — sala, quantidade, docente — vai
 * junto para o nome novo, senão o ajuste sobrevive à disciplina.
 */
export function alterarDisciplina(
  turmaId: string,
  disciplina: string,
  { nome, docente }: { nome: string; docente: string },
): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const novo = nome.trim()
  if (!novo) return false

  const jaExiste = gradeDaTurma(atual).some(
    (a) => a.tipo !== "vaga" && a.disciplina.toLowerCase() === novo.toLowerCase(),
  )
  if (novo !== disciplina && jaExiste) return false

  const gradeEditada = { ...(atual.gradeEditada ?? {}) }
  for (const aula of faixasDaDisciplina(atual, disciplina)) {
    gradeEditada[chaveFaixa(aula.dia, aula.periodo)] = {
      disciplina: novo,
      docente: docente || aula.docente || "",
      alunos: quantidadeDaDisciplina(atual, disciplina),
      local: localDaCelula(aula),
    }
  }

  const docentes = { ...(atual.docentes ?? {}) }
  if (docente) docentes[novo] = docente

  substituirTurma(
    turmaId,
    {
      ...atual,
      gradeEditada,
      ajustes: renomear(atual.ajustes, disciplina, novo),
      qtdDisciplina: renomear(atual.qtdDisciplina, disciplina, novo),
      docentes: Object.keys(docentes).length ? docentes : atual.docentes,
      aulasSemSala: atual.aulasSemSala?.map((a) =>
        a.disciplina === disciplina ? { ...a, disciplina: novo } : a,
      ),
    },
    novo === disciplina
      ? `${novo} salva.`
      : `${disciplina} agora é ${novo}.`,
  )
  return true
}

/** Tira a disciplina da grade toda: as faixas dela ficam vagas e a sala libera. */
export function excluirDisciplina(turmaId: string, disciplina: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const faixas = faixasDaDisciplina(atual, disciplina)
  if (faixas.length === 0) return false

  const gradeEditada = { ...(atual.gradeEditada ?? {}) }
  for (const aula of faixas) gradeEditada[chaveFaixa(aula.dia, aula.periodo)] = null

  substituirTurma(
    turmaId,
    {
      ...atual,
      gradeEditada,
      ajustes: renomear(atual.ajustes, disciplina, ""),
      qtdDisciplina: renomear(atual.qtdDisciplina, disciplina, ""),
      docentes: renomear(atual.docentes, disciplina, ""),
      aulasSemSala: atual.aulasSemSala?.filter((a) => a.disciplina !== disciplina),
    },
    `${disciplina} excluída. As faixas de horário dela ficaram como aula vaga.`,
  )
  return true
}


/* ------------------------------------------------- horário oficial importado */

/** Uma aula como a planilha do horário oficial a descreve. */
export type AulaDoHorario = {
  curso: string
  codigo: string
  turno: Turno
  dia: Dia
  /** Faixa do turno, 1-based — é como a grade numera. */
  faixa: number
  disciplina: string
  docente: string
  /** Código do laboratório, "fora", ou vazio para a sala de referência da turma. */
  local: string
}

export type MudancaHorario = {
  tipo: "Em conflito" | "Alterada" | "Incluída" | "Removida"
  turma: string
  disc: string
  antes: string
  depois: string
}

const quandoFaixa = (aula: { dia: Dia; faixa: number; turno: Turno }) =>
  `${aula.dia.toLowerCase()} · ${aula.faixa}ª aula da ${aula.turno.toLowerCase()}`

/**
 * Escreve o horário oficial na grade. Turma que não existe entra sem estimativa
 * de alunos — é a pendência "sem estimativa", não um zero inventado. Turma que já
 * existe tem a faixa escrita por cima, e o que havia antes vira registro na lista
 * de mudanças: foi isso que mudou no horário do semestre.
 */
export function aplicarHorarioOficial(aulas: AulaDoHorario[]): {
  turmas: string[]
  mudancas: MudancaHorario[]
} {
  let turmas = estado.turmas
  const mudancas: MudancaHorario[] = []
  const afetadas = new Set<string>()
  const criadas = new Set<string>()

  for (const aula of aulas) {
    let alvo = turmas.find(
      (t) => t.codigo.toLowerCase() === aula.codigo.toLowerCase() && t.turno === aula.turno,
    )
    if (!alvo) {
      alvo = {
        id: `${aula.codigo.toLowerCase()}-${aula.turno.toLowerCase()}`,
        codigo: aula.codigo.toUpperCase(),
        ingresso: false,
        curso: aula.curso,
        turno: aula.turno,
        variacao: 0,
        gradeEditada: {},
      }
      turmas = [...turmas, alvo]
      criadas.add(alvo.id)
    }

    const turma = alvo
    const antes = gradeDaTurma(turma).find((c) => c.dia === aula.dia && c.periodo === aula.faixa)
    const escrita: AulaManual = {
      disciplina: aula.disciplina,
      docente: aula.docente,
      alunos: null,
      local: aula.local || "referencia",
    }
    turmas = turmas.map((t) =>
      t.id === turma.id
        ? {
            ...t,
            gradeEditada: { ...(t.gradeEditada ?? {}), [chaveFaixa(aula.dia, aula.faixa)]: escrita },
          }
        : t,
    )
    afetadas.add(turma.id)

    if (criadas.has(turma.id) || !antes || antes.tipo === "vaga") {
      mudancas.push({
        tipo: "Incluída",
        turma: turma.codigo,
        disc: aula.disciplina,
        antes: "não existia",
        depois: quandoFaixa(aula),
      })
    } else if (antes.disciplina !== aula.disciplina || (antes.docente ?? "") !== aula.docente) {
      mudancas.push({
        tipo: "Alterada",
        turma: turma.codigo,
        disc: aula.disciplina,
        antes: antes.docente ? `${antes.disciplina} · ${antes.docente}` : antes.disciplina,
        depois: aula.docente ? `${aula.disciplina} · ${aula.docente}` : aula.disciplina,
      })
    }

    /*
      Duas turmas que usam a mesma sala de referência no mesmo dia e faixa é o
      conflito que o mapa não pode divulgar: entra na lista para ir a Encaixes.
    */
    if (!aula.local && turma.sala) {
      const outra = turmas.find(
        (t) =>
          t.id !== turma.id &&
          t.turno === aula.turno &&
          t.sala === turma.sala &&
          gradeDaTurma(t).some((c) => c.dia === aula.dia && c.periodo === aula.faixa && c.tipo !== "vaga"),
      )
      if (outra) {
        mudancas.push({
          tipo: "Em conflito",
          turma: turma.codigo,
          disc: aula.disciplina,
          antes: `${outra.codigo} já ocupa ${quandoFaixa(aula)}`,
          depois: quandoFaixa(aula),
        })
      }
    }
  }

  publicar({
    turmas,
    aviso:
      `${aulas.length} ${aulas.length === 1 ? "aula gravada" : "aulas gravadas"} do horário oficial` +
      (afetadas.size ? ` em ${afetadas.size} ${afetadas.size === 1 ? "turma" : "turmas"}.` : "."),
  })

  return { turmas: [...afetadas], mudancas }
}
