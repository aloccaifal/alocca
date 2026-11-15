"use client"

import { useSyncExternalStore } from "react"

import {
  blocos as blocosFixture,
  salas as salasFixture,
  type MedicaoItem,
  type Sala,
  type SituacaoSala,
  type TipoSala,
} from "../allocation/rooms-data"
import { DATA_HOJE } from "../calendar/calendar-data"
import { rotuloData } from "../calendar/calendar-logic"
import { horariosPorTurno, type AulaNoTurno } from "../classes/detail-data"
/*
 * Só tipos vêm de classes-data. Importar um valor de lá fecha um ciclo de
 * módulos — `cadeirasDaTurma` já importa esta loja — e o ciclo estoura na
 * inicialização do servidor.
 */
import type { Turma, Turno } from "../classes/classes-data"

import {
  catalogoInicial,
  cursosCadastro,
  disciplinasForaIniciais,
  type Curso,
  type ItemVistoria,
  type NivelCurso,
} from "./registry-data"

/**
 * O cadastro do campus em uma loja só: salas, blocos, cursos, catálogo de
 * vistoria, disciplinas fora da sala e as faixas do semestre em preparação.
 *
 * É aqui — não no `rooms-data` — que se escreve. As telas que decidem sala livre,
 * ocupação ou capacidade leem `salasAtuais()`, então desativar uma sala nesta
 * tela tira a sala das sugestões de alocação e do mapa sem recarregar nada.
 */

export type EntradaHistorico = { em: string; acao: string; detalhe: string }

type Estado = {
  salas: Sala[]
  blocos: Record<string, string>
  cursos: Curso[]
  catalogo: ItemVistoria[]
  disciplinasFora: string[]
  /** Faixas do semestre em preparação; null = igual ao semestre de trabalho. */
  faixasPreparacao: Record<Turno, AulaNoTurno[]> | null
  historico: Record<string, EntradaHistorico[]>
  /** Vistoria começada e não concluída, por sala. */
  rascunhos: Record<string, RascunhoVistoria>
  aviso: string | null
}

/**
 * O que a vistoria contou. Ela só vira capacidade da sala quando for concluída:
 * até lá é rascunho, e a sala continua sendo usada na alocação com o que já tinha.
 */
export type MedidaVistoria = {
  /** null enquanto ninguém contou o total — sem ele não há capacidade a registrar. */
  cadeirasTotal: number | null
  cadeirasProblema: number
  observacoes: string
  itens: Record<string, MedicaoItem>
}

export type RascunhoVistoria = MedidaVistoria & { em: string }

const inicial: Estado = {
  salas: salasFixture,
  blocos: blocosFixture,
  cursos: cursosCadastro,
  catalogo: catalogoInicial,
  disciplinasFora: disciplinasForaIniciais,
  faixasPreparacao: null,
  historico: {},
  rascunhos: {},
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

export type Resultado = { ok: true; aviso: string } | { ok: false; motivo: string }

const ok = (aviso: string): Resultado => ({ ok: true, aviso })
const nao = (motivo: string): Resultado => ({ ok: false, motivo })

/** Toda escrita de cadastro deixa rastro: o que foi feito, quando e por quê. */
function comHistorico(
  estadoBase: Estado,
  chave: string,
  acao: string,
  detalhe = "",
): Estado {
  const entrada: EntradaHistorico = { em: DATA_HOJE, acao, detalhe }
  return {
    ...estadoBase,
    historico: {
      ...estadoBase.historico,
      [chave]: [...(estadoBase.historico[chave] ?? []), entrada],
    },
  }
}

/* ------------------------------------------------------------------ leitura */

export function useSalas(): Sala[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).salas
}
export function useBlocos(): Record<string, string> {
  return useSyncExternalStore(assinar, pegar, pegarServidor).blocos
}
export function useCursos(): Curso[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).cursos
}
export function useCatalogo(): ItemVistoria[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).catalogo
}
export function useDisciplinasFora(): string[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).disciplinasFora
}
export function useFaixasPreparacao(): Record<Turno, AulaNoTurno[]> {
  return useSyncExternalStore(assinar, pegar, pegarServidor).faixasPreparacao ?? horariosPorTurno
}
export function useRascunhosVistoria(): Record<string, RascunhoVistoria> {
  return useSyncExternalStore(assinar, pegar, pegarServidor).rascunhos
}
export function useAvisoCadastro(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

/** Para a lógica pura, fora do React: o cadastro como ele está agora. */
export function salasAtuais(): Sala[] {
  return estado.salas
}
export function salaAtual(codigo: string): Sala | undefined {
  return estado.salas.find((s) => s.codigo === codigo)
}
export function blocosAtuais(): Record<string, string> {
  return estado.blocos
}
export function cursosAtuais(): Curso[] {
  return estado.cursos
}
export function cursoAtual(sigla: string): Curso | undefined {
  return estado.cursos.find((c) => c.sigla === sigla)
}
export function catalogoAtual(): ItemVistoria[] {
  return estado.catalogo
}
export function disciplinasForaAtuais(): string[] {
  return estado.disciplinasFora
}
export function faixasPreparacaoAtuais(): Record<Turno, AulaNoTurno[]> {
  return estado.faixasPreparacao ?? horariosPorTurno
}
export function historicoDe(chave: string): EntradaHistorico[] {
  return estado.historico[chave] ?? []
}
export function avisoCadastroAtual(): string | null {
  return estado.aviso
}

/* -------------------------------------------------------------------- salas */

export const CODIGO_SALA = /^[A-Z]{2,6}-(T|\d{1,2})-\d{2,3}$/

export function codigoDaSala(bloco: string, andar: string, numero: string): string {
  const n = numero.length === 1 ? `0${numero}` : numero
  return `${bloco}-${andar}-${n}`
}

export function andarDoCodigo(codigo: string): string {
  const andar = codigo.split("-")[1]
  return andar === "T" ? "Térreo" : `${andar}º andar`
}

/** A turma que tem esta sala como referência no turno — ela é o motivo de bloqueio. */
function turmasNaSala(sala: string, turmas: Turma[]): Turma[] {
  return turmas.filter((t) => t.sala === sala)
}

export function criarSala({
  bloco,
  andar,
  numero,
  tipo,
}: {
  bloco: string
  andar: string
  numero: string
  tipo: TipoSala
}): Resultado {
  const codigo = codigoDaSala(bloco, andar, numero.trim())
  if (!/^\d+$/.test(numero.trim())) return nao("O número da sala são só algarismos.")
  if (!CODIGO_SALA.test(codigo)) return nao(`${codigo} fora do padrão BLOCO-ANDAR-NÚMERO.`)
  if (salaAtual(codigo)) return nao(`Já existe a sala ${codigo}.`)
  if (!estado.blocos[bloco]) return nao(`O bloco ${bloco} não está cadastrado.`)
  const nova: Sala = {
    codigo,
    bloco,
    andar: andarDoCodigo(codigo),
    tipo,
    cadeiras: null,
    situacao: "Ativa",
    itens: {},
    vistoria: null,
    indisponivel: null,
    lab: null,
    medicao: {},
    observacoes: "",
  }
  publicar(
    comHistorico(
      { ...estado, salas: [...estado.salas, nova], aviso: `Sala ${codigo} cadastrada. Falta a vistoria.` },
      `sala:${codigo}`,
      "Sala cadastrada",
      `${bloco} · ${tipo}`,
    ),
  )
  return ok(`Sala ${codigo} cadastrada. Falta a vistoria.`)
}

/**
 * O código não muda — ele identifica a sala no mapa, nas grades e nas planilhas.
 * Mudam o tipo e o nome que o horário oficial usa para o laboratório.
 */
export function alterarSala(
  codigo: string,
  { tipo, lab }: { tipo: TipoSala; lab: string },
  turmas: Turma[],
): Resultado {
  const sala = salaAtual(codigo)
  if (!sala) return nao(`A sala ${codigo} não está cadastrada.`)
  const donos = turmasNaSala(codigo, turmas)
  const mudancas: string[] = []
  if (donos.length && tipo !== sala.tipo) {
    return nao(
      `A ${codigo} é sala de referência da ${donos.map((t) => t.codigo).join(", ")}: troque a sala dessas turmas antes de mudar o tipo.`,
    )
  }
  if (tipo !== sala.tipo) mudancas.push(`tipo ${sala.tipo} → ${tipo}`)
  const nomeLab = tipo === "Laboratório" ? lab.trim() || null : null
  if ((sala.lab ?? null) !== nomeLab) {
    mudancas.push(`nome no horário ${sala.lab ?? "vazio"} → ${nomeLab ?? "vazio"}`)
  }
  if (!mudancas.length) return ok("Nada mudou.")
  const proxima: Sala = { ...sala, tipo, lab: nomeLab }
  publicar(
    comHistorico(
      {
        ...estado,
        salas: estado.salas.map((s) => (s.codigo === codigo ? proxima : s)),
        aviso: `Sala ${codigo} salva.`,
      },
      `sala:${codigo}`,
      "Sala alterada",
      mudancas.join("; "),
    ),
  )
  return ok(`Sala ${codigo} salva.`)
}

export function alternarSituacaoSala(codigo: string, turmas: Turma[]): Resultado {
  const sala = salaAtual(codigo)
  if (!sala) return nao(`A sala ${codigo} não está cadastrada.`)
  const donos = turmasNaSala(codigo, turmas)
  if (sala.situacao === "Ativa" && donos.length) {
    return nao(
      `A ${codigo} é sala de referência da ${donos.map((t) => t.codigo).join(", ")}: troque a sala dessas turmas antes de desativar.`,
    )
  }
  const situacao: SituacaoSala = sala.situacao === "Ativa" ? "Desativada" : "Ativa"
  publicar(
    comHistorico(
      {
        ...estado,
        salas: estado.salas.map((s) => (s.codigo === codigo ? { ...s, situacao } : s)),
        aviso: `Sala ${codigo} ${situacao === "Ativa" ? "reativada." : "desativada."}`,
      },
      `sala:${codigo}`,
      situacao === "Ativa" ? "Sala reativada" : "Sala desativada",
    ),
  )
  return ok(`Sala ${codigo} ${situacao === "Ativa" ? "reativada." : "desativada."}`)
}

export function registrarIndisponibilidade(
  codigo: string,
  { de, ate, motivo }: { de: string; ate: string; motivo: string },
): Resultado {
  const sala = salaAtual(codigo)
  if (!sala) return nao(`A sala ${codigo} não está cadastrada.`)
  if (!motivo.trim()) return nao("Diga o motivo da indisponibilidade.")
  if (ate < de) return nao("A data final vem antes da inicial.")
  publicar(
    comHistorico(
      {
        ...estado,
        salas: estado.salas.map((s) =>
          s.codigo === codigo ? { ...s, indisponivel: { de, ate, motivo: motivo.trim() } } : s,
        ),
        aviso: `Indisponibilidade da ${codigo} registrada.`,
      },
      `sala:${codigo}`,
      "Indisponibilidade registrada",
      `${de} a ${ate} · ${motivo.trim()}`,
    ),
  )
  return ok(`Indisponibilidade da ${codigo} registrada.`)
}

export function encerrarIndisponibilidade(codigo: string): Resultado {
  const sala = salaAtual(codigo)
  if (!sala || !sala.indisponivel) return nao(`A ${codigo} não está indisponível.`)
  const janela = `${sala.indisponivel.de} a ${sala.indisponivel.ate}`
  publicar(
    comHistorico(
      {
        ...estado,
        salas: estado.salas.map((s) => (s.codigo === codigo ? { ...s, indisponivel: null } : s)),
        aviso: `A ${codigo} voltou a ficar disponível.`,
      },
      `sala:${codigo}`,
      "Indisponibilidade encerrada",
      janela,
    ),
  )
  return ok(`A ${codigo} voltou a ficar disponível.`)
}

/**
 * Concluir a vistoria: a contagem vira a capacidade que a alocação usa, o que não
 * estava presente sai da sala, e o rascunho deixa de existir.
 */
export function registrarVistoriaSala(codigo: string, medida: MedidaVistoria): Resultado {
  const sala = salaAtual(codigo)
  if (!sala) return nao(`A sala ${codigo} não está cadastrada.`)
  if (medida.cadeirasTotal == null) return nao("Informe o total de cadeiras.")
  const emCondicoes = medida.cadeirasTotal - medida.cadeirasProblema
  const presentes = Object.fromEntries(
    Object.entries(medida.itens).filter(([, m]) => m.total > 0),
  )
  const antes = sala.cadeiras
  publicar(
    comHistorico(
      {
        ...estado,
        salas: estado.salas.map((s) =>
          s.codigo === codigo
            ? {
                ...s,
                cadeiras: emCondicoes,
                itens: Object.fromEntries(
                  Object.entries(presentes).map(([nome, m]) => [nome, m.problema === 0]),
                ),
                medicao: presentes,
                observacoes: medida.observacoes,
                vistoria: rotuloData(DATA_HOJE),
              }
            : s,
        ),
        rascunhos: Object.fromEntries(
          Object.entries(estado.rascunhos).filter(([salaComRascunho]) => salaComRascunho !== codigo),
        ),
        aviso:
          `Vistoria da ${codigo} concluída.` +
          (antes !== emCondicoes
            ? ` Capacidade: ${antes ?? "?"} → ${emCondicoes} cadeiras.`
            : ""),
      },
      `sala:${codigo}`,
      "Vistoria concluída",
      `${emCondicoes} cadeiras em condições de uso`,
    ),
  )
  return ok(`Vistoria da ${codigo} concluída.`)
}

/** Rascunho: a contagem fica guardada sem mudar a sala. É o que salva quem foi chamado no meio. */
export function salvarRascunhoVistoria(codigo: string, medida: MedidaVistoria): Resultado {
  if (!salaAtual(codigo)) return nao(`A sala ${codigo} não está cadastrada.`)
  publicar({
    ...estado,
    rascunhos: { ...estado.rascunhos, [codigo]: { ...medida, em: rotuloData(DATA_HOJE) } },
    aviso: `Rascunho da vistoria da ${codigo} salvo. A capacidade da sala não mudou.`,
  })
  return ok(`Rascunho da vistoria da ${codigo} salvo.`)
}

export function descartarRascunhoVistoria(codigo: string): Resultado {
  if (!estado.rascunhos[codigo]) return nao(`A ${codigo} não tem rascunho.`)
  publicar({
    ...estado,
    rascunhos: Object.fromEntries(
      Object.entries(estado.rascunhos).filter(([salaComRascunho]) => salaComRascunho !== codigo),
    ),
    aviso: `Rascunho da ${codigo} descartado.`,
  })
  return ok(`Rascunho da ${codigo} descartado.`)
}

/* ------------------------------------------------------------------- blocos */

export function criarBloco({ sigla, nome }: { sigla: string; nome: string }): Resultado {
  const s = sigla.trim().toUpperCase()
  const n = nome.trim()
  if (!/^[A-Z]{2,6}$/.test(s)) return nao("A sigla deve ter de 2 a 6 letras, sem espaços.")
  if (!n) return nao("Diga o nome do bloco.")
  if (estado.blocos[s]) return nao(`Já existe o bloco ${s}.`)
  if (Object.values(estado.blocos).some((x) => x.toLowerCase() === n.toLowerCase()))
    return nao(`Já existe um bloco com o nome ${n}.`)
  publicar(
    comHistorico(
      { ...estado, blocos: { ...estado.blocos, [s]: n }, aviso: `${n} cadastrado. Cadastre as salas dele.` },
      `bloco:${s}`,
      "Bloco cadastrado",
      `${s} · ${n}`,
    ),
  )
  return ok(`${n} cadastrado. Cadastre as salas dele.`)
}

export function renomearBloco(sigla: string, nome: string): Resultado {
  const n = nome.trim()
  if (!estado.blocos[sigla]) return nao(`O bloco ${sigla} não está cadastrado.`)
  if (!n) return nao("Diga o nome do bloco.")
  if (Object.entries(estado.blocos).some(([s, x]) => s !== sigla && x.toLowerCase() === n.toLowerCase()))
    return nao(`Já existe um bloco com o nome ${n}.`)
  if (estado.blocos[sigla] === n) return ok("Nada mudou.")
  publicar(
    comHistorico(
      { ...estado, blocos: { ...estado.blocos, [sigla]: n }, aviso: "Bloco salvo." },
      `bloco:${sigla}`,
      "Bloco alterado",
      `nome ${estado.blocos[sigla]} → ${n}`,
    ),
  )
  return ok("Bloco salvo.")
}

/** Bloco com sala não se exclui: as salas ficariam sem localização (RN08). */
export function excluirBloco(sigla: string): Resultado {
  if (!estado.blocos[sigla]) return nao(`O bloco ${sigla} não está cadastrado.`)
  const comSala = estado.salas.filter((s) => s.bloco === sigla)
  if (comSala.length) {
    return nao(
      `O ${estado.blocos[sigla]} tem ${comSala.length} sala(s). Desative as salas que deixaram de existir; o bloco continua no histórico.`,
    )
  }
  const { [sigla]: _removido, ...restantes } = estado.blocos
  publicar(
    comHistorico(
      {
        ...estado,
        blocos: restantes,
        cursos: estado.cursos.map((c) => (c.bloco === sigla ? { ...c, bloco: null } : c)),
        aviso: `${_removido} excluído.`,
      },
      `bloco:${sigla}`,
      "Bloco excluído",
      _removido ?? sigla,
    ),
  )
  return ok(`${_removido} excluído.`)
}

/* ------------------------------------------------------------------- cursos */

export function criarCurso(curso: {
  sigla: string
  nome: string
  nivel: NivelCurso
  bloco: string
}): Resultado {
  const sigla = curso.sigla.trim().toUpperCase()
  const nome = curso.nome.trim()
  if (!/^[A-Z0-9]{2,8}$/.test(sigla)) return nao("A sigla deve ter de 2 a 8 letras ou números.")
  if (!nome) return nao("Diga o nome do curso.")
  if (estado.cursos.some((c) => c.sigla === sigla)) return nao(`Já existe o curso com a sigla ${sigla}.`)
  if (estado.cursos.some((c) => c.nome.toLowerCase() === nome.toLowerCase()))
    return nao(`Já existe um curso com esse nome.`)
  if (curso.bloco && !estado.blocos[curso.bloco]) return nao(`O bloco ${curso.bloco} não está cadastrado.`)
  const novo: Curso = { sigla, nome, nivel: curso.nivel, bloco: curso.bloco || null, inativo: false }
  publicar(
    comHistorico(
      { ...estado, cursos: [...estado.cursos, novo], aviso: `${nome} cadastrado.` },
      `curso:${sigla}`,
      "Curso cadastrado",
      nome,
    ),
  )
  return ok(`${nome} cadastrado.`)
}

export function alterarCurso(
  sigla: string,
  curso: { nome: string; nivel: NivelCurso; bloco: string },
): Resultado {
  const atual = cursoAtual(sigla)
  if (!atual) return nao(`O curso ${sigla} não está cadastrado.`)
  const nome = curso.nome.trim()
  if (!nome) return nao("Diga o nome do curso.")
  if (estado.cursos.some((c) => c.sigla !== sigla && c.nome.toLowerCase() === nome.toLowerCase()))
    return nao(`Já existe um curso com esse nome.`)
  if (curso.bloco && !estado.blocos[curso.bloco]) return nao(`O bloco ${curso.bloco} não está cadastrado.`)
  const mudancas: string[] = []
  if (atual.nome !== nome) mudancas.push(`nome ${atual.nome} → ${nome}`)
  if (atual.nivel !== curso.nivel) mudancas.push(`nível ${atual.nivel} → ${curso.nivel}`)
  if ((atual.bloco ?? "") !== curso.bloco)
    mudancas.push(`bloco ${atual.bloco ?? "nenhum"} → ${curso.bloco || "nenhum"}`)
  if (!mudancas.length) return ok("Nada mudou.")
  const proximo: Curso = { ...atual, nome, nivel: curso.nivel, bloco: curso.bloco || null }
  publicar(
    comHistorico(
      {
        ...estado,
        cursos: estado.cursos.map((c) => (c.sigla === sigla ? proximo : c)),
        aviso: "Curso salvo.",
      },
      `curso:${sigla}`,
      "Curso alterado",
      mudancas.join("; "),
    ),
  )
  return ok("Curso salvo.")
}

/** Curso com turma no semestre de trabalho não se desativa: as turmas ficariam órfãs. */
export function alternarCurso(sigla: string, turmas: Turma[]): Resultado {
  const curso = cursoAtual(sigla)
  if (!curso) return nao(`O curso ${sigla} não está cadastrado.`)
  const comTurma = turmas.filter((t) => t.curso === curso.nome)
  if (!curso.inativo && comTurma.length) {
    return nao(
      `${curso.nome} tem ${comTurma.length} turma(s) no semestre de trabalho: desative depois que o curso deixar de ter turmas.`,
    )
  }
  const inativo = !curso.inativo
  publicar(
    comHistorico(
      {
        ...estado,
        cursos: estado.cursos.map((c) => (c.sigla === sigla ? { ...c, inativo } : c)),
        aviso: `${curso.nome} ${inativo ? "desativado." : "reativado."}`,
      },
      `curso:${sigla}`,
      inativo ? "Curso desativado" : "Curso reativado",
    ),
  )
  return ok(`${curso.nome} ${inativo ? "desativado." : "reativado."}`)
}

/* -------------------------------------------------- catálogo e fora da sala */

export function criarItemVistoria(nome: string): Resultado {
  const n = nome.trim()
  if (!n) return nao("Diga o nome do item.")
  if (estado.catalogo.some((i) => i.nome.toLowerCase() === n.toLowerCase()))
    return nao("Já existe esse item no catálogo.")
  publicar(
    comHistorico(
      { ...estado, catalogo: [...estado.catalogo, { nome: n, ativo: true }], aviso: `${n} incluído no catálogo.` },
      `item:${n}`,
      "Item cadastrado",
      n,
    ),
  )
  return ok(`${n} incluído no catálogo.`)
}

/** Renomear leva junto o que já foi registrado nas salas — o histórico não se perde. */
export function renomearItemVistoria(nome: string, novoNome: string): Resultado {
  const n = novoNome.trim()
  if (!n) return nao("Diga o nome do item.")
  if (estado.catalogo.some((i) => i.nome !== nome && i.nome.toLowerCase() === n.toLowerCase()))
    return nao("Já existe esse item no catálogo.")
  if (nome === n) return ok("Nada mudou.")
  const comOMesmoItem = (s: Sala): Sala => {
    if (s.itens[nome] === undefined) return s
    const medidos: Record<string, boolean> = {}
    for (const [item, funciona] of Object.entries(s.itens)) {
      if (item !== nome) medidos[item] = funciona
    }
    medidos[n] = s.itens[nome]
    return { ...s, itens: medidos }
  }
  publicar(
    comHistorico(
      {
        ...estado,
        catalogo: estado.catalogo.map((i) => (i.nome === nome ? { ...i, nome: n } : i)),
        salas: estado.salas.map(comOMesmoItem),
        aviso: `Item renomeado para ${n}.`,
      },
      `item:${nome}`,
      "Item renomeado",
      `${nome} → ${n}`,
    ),
  )
  return ok(`Item renomeado para ${n}.`)
}

export function alternarItemVistoria(nome: string): Resultado {
  const item = estado.catalogo.find((i) => i.nome === nome)
  if (!item) return nao(`O item ${nome} não está no catálogo.`)
  const ativo = !item.ativo
  publicar(
    comHistorico(
      {
        ...estado,
        catalogo: estado.catalogo.map((i) => (i.nome === nome ? { ...i, ativo } : i)),
        aviso: `${nome} ${ativo ? "voltou ao formulário." : "saiu do formulário de vistoria."}`,
      },
      `item:${nome}`,
      ativo ? "Voltou ao formulário" : "Saiu do formulário",
    ),
  )
  return ok(`${nome} ${ativo ? "voltou ao formulário." : "saiu do formulário."}`)
}

export function adicionarDisciplinaFora(nome: string): Resultado {
  const n = nome.trim()
  if (!n) return nao("Diga o nome da disciplina.")
  if (estado.disciplinasFora.some((d) => d.toLowerCase() === n.toLowerCase()))
    return nao(`${n} já está na lista.`)
  publicar(
    comHistorico(
      { ...estado, disciplinasFora: [...estado.disciplinasFora, n], aviso: `${n} passa a ficar fora da sala.` },
      "disciplinas-fora",
      "Disciplina fora da sala incluída",
      n,
    ),
  )
  return ok(`${n} passa a ficar fora da sala.`)
}

export function removerDisciplinaFora(nome: string): Resultado {
  if (!estado.disciplinasFora.includes(nome)) return nao(`${nome} não está na lista.`)
  publicar(
    comHistorico(
      {
        ...estado,
        disciplinasFora: estado.disciplinasFora.filter((d) => d !== nome),
        aviso: `${nome} voltou a usar a sala de referência.`,
      },
      "disciplinas-fora",
      "Disciplina fora da sala removida",
      nome,
    ),
  )
  return ok(`${nome} voltou a usar a sala de referência.`)
}

/* ------------------------------------------------------------------ faixas */

/**
 * "9h50" vem depois de "10h40" — comparar como texto erraria a ordem das aulas.
 * O horário do cadastro é HhMM, então se comparam minutos.
 */
export function minutosDoHorario(horario: string): number {
  const [h, m] = horario.split("h")
  const horas = Number(h)
  const minutos = Number(m ?? 0)
  if (!Number.isFinite(horas) || !Number.isFinite(minutos)) return Number.NaN
  return horas * 60 + minutos
}

/**
 * As faixas do semestre em preparação são as únicas que se editam: mexer nas do
 * semestre de trabalho desalinharia aulas e reservas já registradas.
 */
export function salvarFaixas(turno: Turno, horarios: string[]): Resultado {
  if (!horarios.length) return nao("O turno precisa de pelo menos uma faixa de horário.")
  for (let i = 0; i < horarios.length; i++) {
    if (!horarios[i]) return nao(`Falta o horário da ${i + 1}ª aula.`)
    const atual = minutosDoHorario(horarios[i])
    if (Number.isNaN(atual)) return nao(`${horarios[i]} não é um horário no formato 7h00.`)
    if (i && atual <= minutosDoHorario(horarios[i - 1]))
      return nao(`A ${i + 1}ª aula não começa depois da ${i}ª.`)
  }
  const base = faixasPreparacaoAtuais()
  const proximas: Record<Turno, AulaNoTurno[]> = {
    Manhã: base.Manhã,
    Tarde: base.Tarde,
    Noite: base.Noite,
  }
  proximas[turno] = horarios.map((horario, i) => ({ periodo: i + 1, horario }))
  publicar(
    comHistorico(
      { ...estado, faixasPreparacao: proximas, aviso: `Faixas da ${turno.toLowerCase()} salvas para o semestre em preparação.` },
      `faixas:${turno}`,
      "Faixas alteradas",
      `${turno}: ${horarios.join(", ")}`,
    ),
  )
  return ok(`Faixas da ${turno.toLowerCase()} salvas para o semestre em preparação.`)
}

export function limparAvisoCadastro() {
  publicar({ ...estado, aviso: null })
}

/* ------------------------------------------------- escrita em lote (importação) */

/**
 * A planilha já foi conferida linha a linha na tela; aqui o cadastro escreve de
 * uma vez, para a importação não deixar metade do arquivo gravado.
 */
export type SalaImportada = {
  codigo: string
  bloco: string
  nomeBloco?: string
  tipo: TipoSala
  lab: string
  situacao: SituacaoSala
}

export function importarSalas(linhas: SalaImportada[]): number {
  let blocos = estado.blocos
  let salas = estado.salas
  let gravadas = 0
  const historico = { ...estado.historico }

  for (const linha of linhas) {
    if (!blocos[linha.bloco] && linha.nomeBloco) {
      blocos = { ...blocos, [linha.bloco]: linha.nomeBloco }
    }
    const existente = salas.find((s) => s.codigo === linha.codigo)
    const atual: Sala = existente
      ? {
          ...existente,
          tipo: linha.tipo,
          situacao: linha.situacao,
          lab: linha.tipo === "Laboratório" && linha.lab ? linha.lab : existente.lab,
        }
      : {
          codigo: linha.codigo,
          bloco: linha.bloco,
          andar: andarDoCodigo(linha.codigo),
          tipo: linha.tipo,
          cadeiras: null,
          situacao: linha.situacao,
          itens: {},
          vistoria: null,
          indisponivel: null,
          lab: linha.tipo === "Laboratório" && linha.lab ? linha.lab : null,
          medicao: {},
          observacoes: "",
        }
    salas = existente
      ? salas.map((s) => (s.codigo === linha.codigo ? atual : s))
      : [...salas, atual]
    historico[`sala:${linha.codigo}`] = [
      ...(historico[`sala:${linha.codigo}`] ?? []),
      { em: DATA_HOJE, acao: existente ? "Sala atualizada por planilha" : "Sala cadastrada por planilha", detalhe: `${linha.tipo} · ${linha.situacao}` },
    ]
    gravadas++
  }

  publicar({ ...estado, blocos, salas, historico, aviso: `${gravadas} ${gravadas === 1 ? "sala gravada" : "salas gravadas"}.` })
  return gravadas
}

export type CursoImportado = { sigla: string; nome: string; nivel: NivelCurso; bloco: string }

export function importarCursos(cursos: CursoImportado[]): number {
  let lista = estado.cursos
  const historico = { ...estado.historico }
  for (const curso of cursos) {
    const existente = lista.find((c) => c.sigla === curso.sigla)
    const registro: Curso = {
      sigla: curso.sigla,
      nome: curso.nome,
      nivel: curso.nivel,
      bloco: curso.bloco || null,
      inativo: existente?.inativo ?? false,
    }
    lista = existente ? lista.map((c) => (c.sigla === curso.sigla ? registro : c)) : [...lista, registro]
    historico[`curso:${curso.sigla}`] = [
      ...(historico[`curso:${curso.sigla}`] ?? []),
      { em: DATA_HOJE, acao: existente ? "Curso atualizado por planilha" : "Curso cadastrado por planilha", detalhe: curso.nome },
    ]
  }
  publicar({ ...estado, cursos: lista, historico, aviso: `${cursos.length} ${cursos.length === 1 ? "curso gravado" : "cursos gravados"}.` })
  return cursos.length
}

export function importarCatalogo(nomes: string[]): number {
  let catalogo = estado.catalogo
  const historico = { ...estado.historico }
  let novos = 0
  for (const nome of nomes) {
    if (catalogo.some((i) => i.nome.toLowerCase() === nome.toLowerCase())) continue
    catalogo = [...catalogo, { nome, ativo: true }]
    historico[`item:${nome}`] = [
      ...(historico[`item:${nome}`] ?? []),
      { em: DATA_HOJE, acao: "Item cadastrado por planilha", detalhe: nome },
    ]
    novos++
  }
  publicar({ ...estado, catalogo, historico, aviso: `${novos} ${novos === 1 ? "item novo no catálogo" : "itens novos no catálogo"}.` })
  return novos
}

export function importarDisciplinasFora(nomes: string[]): number {
  const novas = nomes.filter(
    (n) => !estado.disciplinasFora.some((d) => d.toLowerCase() === n.toLowerCase()),
  )
  publicar({
    ...estado,
    disciplinasFora: [...estado.disciplinasFora, ...novas],
    aviso: `${novas.length} ${novas.length === 1 ? "disciplina fora da sala" : "disciplinas fora da sala"} gravada${novas.length === 1 ? "" : "s"}.`,
  })
  return novas.length
}

/** Devolve ao fixture. O estado é da aba aberta, então recarregar já faria isso. */
export function resetarCadastro() {
  publicar(inicial)
}
