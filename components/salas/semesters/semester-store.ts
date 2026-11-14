"use client"

import { useSyncExternalStore } from "react"

import { diasSemAula as diasSemAulaFixture, type DiaSemAula } from "../calendar/calendar-data"

import {
  SEMESTRE_DE_TRABALHO,
  semestresIniciais,
  type HerancaSemestre,
  type Semestre,
} from "./semester-data"

/**
 * Os semestres e os dias sem aula em uma loja só: a grade, a agenda e as reservas
 * perguntam ao calendário, e o calendário responde a partir daqui.
 */

type Estado = {
  semestres: Semestre[]
  diasSemAula: DiaSemAula[]
  aviso: string | null
}

const inicial: Estado = {
  semestres: semestresIniciais,
  diasSemAula: diasSemAulaFixture,
  aviso: null,
}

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

function pegarServidor() {
  return inicial
}

/** Datas ISO ordenam como texto; o comparador diz isso em vez de deixar subtender. */
const ordemIso = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** O que a loja responde: gravou (com o aviso) ou recusou (com o motivo). */
export type Resultado = { ok: boolean; aviso: string; motivo: string }
const ok = (aviso: string): Resultado => ({ ok: true, aviso, motivo: "" })
const nao = (motivo: string): Resultado => ({ ok: false, aviso: "", motivo })

export function useSemestres(): Semestre[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).semestres
}
export function useDiasSemAula(): DiaSemAula[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).diasSemAula
}
export function useAvisoSemestre(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

export function semestresAtuais(): Semestre[] {
  return estado.semestres
}
export function diasSemAulaAtuais(): DiaSemAula[] {
  return estado.diasSemAula
}
export function semestreAtual(codigo: string): Semestre | undefined {
  return estado.semestres.find((s) => s.codigo === codigo)
}

/** "2026.1" → número que cresce com o tempo: serve para saber quem é o anterior. */
export function indiceSemestre(codigo: string): number {
  if (!/^\d{4}\.[12]$/.test(codigo)) return Number.NaN
  const [ano, metade] = codigo.split(".").map(Number)
  return ano * 2 + metade
}

/** Os semestres que podem formar o ano letivo com este: o anterior e o seguinte, ainda sem par. */
export function paresDisponiveis(codigo: string, semestres = estado.semestres): Semestre[] {
  const indice = indiceSemestre(codigo)
  return semestres.filter(
    (s) => !s.ano && Math.abs(indiceSemestre(s.codigo) - indice) === 1,
  )
}

/** O que impede excluir o semestre — vazio quando pode. */
export function motivoNaoExcluir(s: Semestre): string {
  if (s.codigo === SEMESTRE_DE_TRABALHO || s.situacao === "Semestre de trabalho")
    return "É o semestre de trabalho."
  if (s.situacao !== "Em preparação")
    return "Semestres encerrados ficam no histórico de vistorias, mapas e indicadores."
  if (s.heranca) return "A preparação deste semestre já foi confirmada."
  return ""
}

function erroDeDatas(codigo: string, inicio: string, fim: string, semestres: Semestre[]): string | null {
  if (!/^\d{4}\.[12]$/.test(codigo)) return "O semestre se escreve como 2026.1 ou 2026.2."
  if (!inicio || !fim) return "Informe a data de início e a de término."
  if (fim <= inicio) return "Informe um término posterior ao início."
  const choque = semestres.find((p) => p.codigo !== codigo && p.inicio <= fim && p.fim >= inicio)
  if (choque)
    return `As datas coincidem com o semestre ${choque.codigo} (${choque.inicio} a ${choque.fim}). Ajuste o início ou o término.`
  const foraDeOrdem = semestres.find(
    (p) =>
      p.codigo !== codigo &&
      indiceSemestre(p.codigo) < indiceSemestre(codigo) !== (p.inicio < inicio),
  )
  if (foraDeOrdem)
    return `As datas não seguem a ordem dos semestres: confira em relação ao ${foraDeOrdem.codigo}.`
  return null
}

export function criarSemestre({
  codigo,
  inicio,
  fim,
  par,
}: {
  codigo: string
  inicio: string
  fim: string
  par?: string
}): Resultado {
  if (estado.semestres.some((s) => s.codigo === codigo)) return nao("Este semestre já está cadastrado.")
  const erro = erroDeDatas(codigo, inicio, fim, estado.semestres)
  if (erro) return nao(erro)

  const novo: Semestre = { codigo, inicio, fim, ano: null, situacao: "Em preparação", heranca: null }
  const semestres = [novo, ...estado.semestres]
  if (par) {
    const outro = paresDisponiveis(codigo, semestres).find((s) => s.codigo === par)
    if (!outro) return nao("Escolha o semestre anterior ou o seguinte, ainda sem ano letivo do técnico.")
    const nome = [codigo, outro.codigo].sort().join("/")
    novo.ano = nome
    return publicarSemestres(
      semestres.map((s) => (s.codigo === outro.codigo ? { ...s, ano: nome } : s)),
      `Semestre ${codigo} criado, ano letivo ${nome}.`,
    )
  }
  return publicarSemestres(semestres, `Semestre ${codigo} criado.`)
}

export function alterarSemestre(codigo: string, { inicio, fim }: { inicio: string; fim: string }): Resultado {
  const alvo = semestreAtual(codigo)
  if (!alvo) return nao(`O semestre ${codigo} não está cadastrado.`)
  const erro = erroDeDatas(codigo, inicio, fim, estado.semestres)
  if (erro) return nao(erro)
  return publicarSemestres(
    estado.semestres.map((s) => (s.codigo === codigo ? { ...s, inicio, fim } : s)),
    `Datas do ${codigo} atualizadas.`,
  )
}

export function excluirSemestre(codigo: string): Resultado {
  const alvo = semestreAtual(codigo)
  if (!alvo) return nao(`O semestre ${codigo} não está cadastrado.`)
  const bloqueio = motivoNaoExcluir(alvo)
  if (bloqueio) return nao(bloqueio)
  const semestres = estado.semestres
    .filter((s) => s.codigo !== codigo)
    .map((s) => (s.ano === alvo.ano && alvo.ano ? { ...s, ano: null } : s))
  return publicarSemestres(semestres, `Semestre ${codigo} excluído.`)
}

export function vincularAnoLetivo(codigo: string, outroCodigo: string): Resultado {
  const alvo = semestreAtual(codigo)
  if (!alvo) return nao(`O semestre ${codigo} não está cadastrado.`)
  if (alvo.ano) return nao(`O ${codigo} já está no ano letivo ${alvo.ano}.`)
  const outro = paresDisponiveis(codigo).find((s) => s.codigo === outroCodigo)
  if (!outro) return nao("Escolha o semestre anterior ou o seguinte, ainda sem ano letivo do técnico.")
  const nome = [codigo, outro.codigo].sort().join("/")
  return publicarSemestres(
    estado.semestres.map((s) => (s.codigo === codigo || s.codigo === outro.codigo ? { ...s, ano: nome } : s)),
    `Ano letivo ${nome} definido.`,
  )
}

export function desfazerAnoLetivo(codigo: string): Resultado {
  const alvo = semestreAtual(codigo)
  if (!alvo?.ano) return nao(`O ${codigo} não está em um ano letivo.`)
  const nome = alvo.ano
  return publicarSemestres(
    estado.semestres.map((s) => (s.ano === nome ? { ...s, ano: null } : s)),
    `Ano letivo ${nome} desfeito. Os dois semestres continuam cadastrados.`,
  )
}

export function confirmarPreparacao(codigo: string, heranca: Omit<HerancaSemestre, "em">): Resultado {
  const alvo = semestreAtual(codigo)
  if (!alvo) return nao(`O semestre ${codigo} não está cadastrado.`)
  if (alvo.situacao !== "Em preparação") return nao("Só se prepara o semestre que está em preparação.")
  return publicarSemestres(
    estado.semestres.map((s) =>
      s.codigo === codigo ? { ...s, heranca: { ...heranca, em: "15/04/2026" } } : s,
    ),
    `Preparação do ${codigo} confirmada.`,
  )
}

function publicarSemestres(semestres: Semestre[], aviso: string): Resultado {
  publicar({ ...estado, semestres, aviso })
  return ok(aviso)
}

/* ------------------------------------------------------------ dias sem aula */

export function marcarDiaSemAula(data: string, motivo: string): Resultado {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return nao("A data se escreve 2026-05-04.")
  if (!motivo.trim()) return nao("Diga o motivo do dia sem aula.")
  if (!estado.semestres.some((s) => data >= s.inicio && data <= s.fim))
    return nao(`O dia ${data} não cai em nenhum semestre cadastrado.`)
  if (estado.diasSemAula.some((d) => d.data === data)) return nao("Este dia já está marcado como dia sem aula.")
  const dias = [...estado.diasSemAula, { data, motivo: motivo.trim() }].sort((a, b) => ordemIso(a.data, b.data))
  publicar({ ...estado, diasSemAula: dias, aviso: `${data} marcado como dia sem aula.` })
  return ok(`${data} marcado como dia sem aula.`)
}

export function desmarcarDiaSemAula(data: string): Resultado {
  if (!estado.diasSemAula.some((d) => d.data === data)) return nao("Este dia não está marcado.")
  const dias = estado.diasSemAula.filter((d) => d.data !== data)
  publicar({ ...estado, diasSemAula: dias, aviso: `${data} saiu da lista de dias sem aula.` })
  return ok(`${data} saiu da lista de dias sem aula.`)
}

export function importarDiasSemAula(dias: DiaSemAula[]): number {
  let lista = estado.diasSemAula
  let novos = 0
  for (const dia of dias) {
    if (lista.some((d) => d.data === dia.data)) continue
    lista = [...lista, dia]
    novos += 1
  }
  lista = [...lista].sort((a, b) => ordemIso(a.data, b.data))
  publicar({ ...estado, diasSemAula: lista, aviso: `${novos} ${novos === 1 ? "dia marcado" : "dias marcados"} como dia sem aula.` })
  return novos
}

export function resetarSemestres() {
  publicar(inicial)
}
