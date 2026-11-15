import type { Sala } from "../allocation/rooms-data"
import type { Turma } from "../classes/classes-data"
import { dataPl, repetidaAntes, textoPl, type ConfigImportacao } from "../import/spreadsheet"
import type { Destinacao, UsoFixo } from "../uses/uses-store"

import { gruposHeranca, type GrupoHeranca } from "./semester-data"
import {
  diasSemAulaAtuais,
  indiceSemestre,
  importarDiasSemAula,
  semestresAtuais,
} from "./semester-store"

/**
 * O que o semestre em preparação pode herdar do anterior, e o que não pode.
 * A regra que importa é a da sala: desativada, indisponível nas datas do semestre
 * novo, ou já tomada por outro uso escolhido — o registro fica de fora com o motivo.
 */

export type RegistroHerdado = {
  chave: GrupoHeranca
  /** Código da sala, quando o registro é de uma sala. */
  sala?: string
  turno?: string
  curso?: string
  /** Disciplina, atividade ou turma — o que a tela mostra como identidade. */
  nome: string
  /** Texto que a tela mostra ao lado da escolha. */
  detalhe: string
}

export function nomeRegistro(r: RegistroHerdado): string {
  return r.detalhe
}

export function registrosHerdaveis({
  turmas,
  salas,
  usos,
  destinacoes,
  disciplinasFora,
  mesmoAnoLetivo,
}: {
  turmas: Turma[]
  salas: Sala[]
  usos: UsoFixo[]
  destinacoes: Destinacao[]
  disciplinasFora: string[]
  /** A sala de referência só passa adiante dentro do ano letivo do técnico. */
  mesmoAnoLetivo: boolean
}): Record<GrupoHeranca, RegistroHerdado[]> {
  const registros: Record<GrupoHeranca, RegistroHerdado[]> = {
    turmas: [],
    usosFixos: [],
    destinacoes: [],
    disciplinasFora: [],
    vistorias: [],
  }

  if (mesmoAnoLetivo) {
    registros.turmas = turmas
      .filter((t) => t.nivel === "Técnico" && t.sala)
      .map((t) => ({
        chave: "turmas" as const,
        sala: t.sala,
        turno: t.turno,
        curso: t.curso,
        nome: t.codigo,
        detalhe: `${t.codigo} · ${t.turno} → ${t.sala}`,
      }))
  }

  registros.usosFixos = usos.map((u) => ({
    chave: "usosFixos" as const,
    sala: u.sala,
    turno: u.turno,
    nome: u.atividade,
    detalhe: `${u.sala} · ${u.turno} · ${u.atividade}`,
  }))

  registros.destinacoes = destinacoes.map((d) => ({
    chave: "destinacoes" as const,
    sala: d.sala,
    turno: d.turno,
    curso: d.curso,
    nome: d.curso,
    detalhe: `${d.sala} · ${d.turno} · ${d.curso}`,
  }))

  registros.disciplinasFora = disciplinasFora.map((d) => ({
    chave: "disciplinasFora" as const,
    nome: d,
    detalhe: d,
  }))

  registros.vistorias = salas
    .filter((s) => s.vistoria && s.situacao === "Ativa")
    .map((s) => ({
      chave: "vistorias" as const,
      sala: s.codigo,
      nome: s.codigo,
      detalhe: `${s.codigo} · ${s.cadeiras == null ? "cadeiras não informadas" : `${s.cadeiras} cadeiras`} · vistoria de ${s.vistoria}`,
    }))

  return registros
}

/** O que entra no semestre novo e o que fica de fora, com o motivo que a tela mostra. */
export function revisarHeranca(
  selecionados: RegistroHerdado[],
  { inicio, fim, salas }: { inicio: string; fim: string; salas: Sala[] },
): { aceitos: RegistroHerdado[]; recusas: { registro: string; motivo: string }[] } {
  const aceitos: RegistroHerdado[] = []
  const recusas: { registro: string; motivo: string }[] = []
  const ocupacoes = new Map<string, RegistroHerdado>()

  for (const registro of selecionados) {
    let motivo = ""
    if (registro.chave === "vistorias" || registro.chave === "disciplinasFora") {
      if (registro.chave === "vistorias") {
        const sala = salas.find((s) => s.codigo === registro.sala)
        if (!sala || sala.situacao !== "Ativa") motivo = "Sala desativada ou ausente do cadastro."
      }
    } else {
      const sala = salas.find((s) => s.codigo === registro.sala)
      if (!registro.sala) motivo = "Turma sem sala de referência na origem."
      else if (!sala || sala.situacao !== "Ativa") motivo = "Sala desativada ou ausente do cadastro."
      else if (
        sala.indisponivel &&
        sala.indisponivel.de <= fim &&
        sala.indisponivel.ate >= inicio
      )
        motivo = "Sala indisponível nas datas do novo semestre."
      else {
        const faixa = `${registro.sala}|${registro.turno}`
        const uso = ocupacoes.get(faixa)
        if (uso && (registro.chave !== "destinacoes" || uso.curso !== registro.curso))
          motivo = "A sala já tem outro uso selecionado neste turno."
      }
    }

    if (motivo) recusas.push({ registro: nomeRegistro(registro), motivo })
    else {
      if (registro.chave !== "destinacoes" && registro.sala)
        ocupacoes.set(`${registro.sala}|${registro.turno}`, registro)
      aceitos.push(registro)
    }
  }

  return { aceitos, recusas }
}

/** O semestre anterior ao código pedido, se estiver cadastrado. */
export function semestreAnterior(codigo: string, semestres: { codigo: string }[]): string | null {
  const indice = indiceSemestre(codigo)
  const anterior = semestres.find((s) => indiceSemestre(s.codigo) === indice - 1)
  return anterior?.codigo ?? null
}

/* --------------------------------------------------- dias sem aula por planilha */

export type LinhaDiaSemAula = { data: string | null; motivo: string }

export function configDiasSemAula(): ConfigImportacao<LinhaDiaSemAula> {
  return {
    titulo: "Importar dias sem aula por planilha",
    arquivoModelo: "modelo_dias_sem_aula.csv",
    chave: "a mesma data",
    instrucoes: [
      "Uma linha por dia. Feriado, ponto facultativo ou dia em que o campus não tem aula.",
      "Dia já marcado não é duplicado: a linha é ignorada.",
    ],
    campos: [
      { chave: "data", titulo: "Data", obrigatorio: true, instrucao: "aaaa-mm-dd.", exemplo: "2026-05-04" },
      { chave: "motivo", titulo: "Motivo", obrigatorio: true, exemplo: "Dia do Trabalho" },
    ],
    exemplo: [
      { data: "2026-05-04", motivo: "Dia do Trabalho" },
      { data: "2026-06-11", motivo: "Festa junina" },
      { data: "09/07", motivo: "Data escrita errado" },
      { data: "2026-06-11", motivo: "Repetido na planilha" },
      { data: "2026-07-02", motivo: "" },
    ],
    ler: (b) => {
      const data = dataPl(b.data)
      return {
        data: data && data !== "inválida" ? data : null,
        motivo: textoPl(b.motivo),
      }
    },
    validar: (l, i, todas) => {
      if (!l.data) return { problema: "Data inválida: use aaaa-mm-dd" }
      if (!l.motivo) return { problema: "Motivo não informado" }
      if (!semestresAtuais().some((s) => l.data! >= s.inicio && l.data! <= s.fim))
        return { problema: `Data fora dos semestres cadastrados` }
      const repetida = repetidaAntes(todas, i, (x) => x.data ?? "")
      if (repetida) return { problema: `Data repetida na planilha (linha ${repetida})` }
      const existente = diasMarcadosNa(l.data)
      if (existente) return { acao: "atualiza", nota: `já marcado: ${existente}` }
      return { acao: "inclui", nota: "" }
    },
    colunas: ["Data", "Motivo"],
    celulas: (l) => [l.data ?? "—", l.motivo],
    gravar: (linhas) => importarDiasSemAula(linhas.map((l) => ({ data: l.data!, motivo: l.motivo }))),
  }
}

function diasMarcadosNa(data: string): string | null {
  return diasSemAulaAtuais().find((d) => d.data === data)?.motivo ?? null
}

export { gruposHeranca }
