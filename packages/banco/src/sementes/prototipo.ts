/**
 * Lê os dados de exemplo do protótipo (`sementes/dados-do-prototipo.json`).
 *
 * O JSON é exportado do `prototipo-real/dados.js` (documentos do TCC) pelo
 * `prototipo-real/exportar-dados.mjs`, com as grades já calculadas. A semente só
 * lê dados: não executa o código do protótipo. Não edite o JSON à mão; mude o
 * protótipo e exporte de novo.
 *
 * O protótipo também põe a turma de origem da 912C em `complementos.js`; a
 * semente repete isso (`ORIGENS`, em `demonstracao.ts`).
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

export type TurnoDoPrototipo = "manha" | "tarde" | "noite"

export interface AulaDaGrade {
  disc?: string
  docente?: string
  /** Código da sala de laboratório indicada no horário. */
  lab?: string
  /** Segundo laboratório, na turma dividida. */
  lab2?: string
  dividida?: boolean
  /** Disciplina fora da sala (decisão 13). */
  fora?: boolean
  /** Faixa sem aula. */
  vaga?: boolean
}

export interface DadosDoPrototipo {
  DIAS: string[]
  TURNOS: Record<TurnoDoPrototipo, { nome: string; faixas: [string, string][] }>
  blocos: { id: string; nome: string }[]
  salas: {
    codigo: string
    bloco: string
    tipo: "Sala convencional" | "Laboratório"
    cadeiras: number | null
    situacao: "Ativa" | "Desativada"
    itens: Record<string, [number, boolean]>
    vistoria: string | null
    indisponivel: { de: string; ate: string; motivo: string } | null
    lab?: string
  }[]
  cursos: { id: string; nome: string; nivel: "Técnico" | "Superior"; bloco: string | null }[]
  turmas: {
    id: string
    nome: string
    curso: string
    turno: TurnoDoPrototipo
    estimativa: number | null
    sala: string | null
    qtdDisciplina: Record<string, number>
    ingresso: boolean
    vagas?: number
    /** grade[dia][faixa], com o dia 0 na segunda-feira. */
    grade: AulaDaGrade[][]
  }[]
  aulasSemSala: {
    id: string
    turma: string | null
    nome?: string
    disc: string
    turno: TurnoDoPrototipo
    dia: number
    faixas: number[]
    motivo: string
    qtd?: number
  }[]
  usosFixos: { sala: string; turno: TurnoDoPrototipo; atividade: string }[]
  destinacoes: { sala: string; turno: TurnoDoPrototipo; curso: string }[]
  reservas: {
    id: string
    data: string
    sala: string
    turno: TurnoDoPrototipo
    faixas: number[]
    responsavel: string
    finalidade: "Evento" | "Reposição" | "Aula extra" | "Outra"
    participantes: number
    situacao: "Ativa" | "Cancelada"
    motivo?: string
    serie?: string
  }[]
  excecoes: {
    id: string
    data: string
    turma: string
    tipo: "Turma fora numa data" | "Aula que não vai ocorrer"
    turno?: TurnoDoPrototipo
    faixasIdx?: number[]
    motivo: string
  }[]
  eventualidadesOrfas: {
    id: string
    turma: string
    data: string
    turno: TurnoDoPrototipo
    faixa: number
    tipo: string
    descricao: string
  }[]
  diasSemAula: { data: string; motivo: string }[]
  semestres: { codigo: string; inicio: string; fim: string; ano: string | null; situacao: string }[]
  usuarios: { nome: string; login: string; ramal: string; papeis: string[]; ativo: boolean }[]
  itensVistoria: { nome: string; ativo: boolean }[]
  disciplinasFora: string[]
  versoesMapa: { versao: number; data: string; por: string }[]
  horarioVersao: number
  limiteSobra: number
}

/** Os dados exportados do protótipo, dentro do pacote. */
export const ARQUIVO_DO_PROTOTIPO = fileURLToPath(new URL("../../sementes/dados-do-prototipo.json", import.meta.url))

export function lerDadosDoPrototipo(arquivo = ARQUIVO_DO_PROTOTIPO): DadosDoPrototipo {
  return JSON.parse(readFileSync(arquivo, "utf8")) as DadosDoPrototipo
}
