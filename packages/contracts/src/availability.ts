/**
 * Contratos de Disponibilidade e reservas (UC28 a UC39; RF068, RF070 a RF080,
 * RF082 a RF084, RF118 a RF122; RN11, RN12, RN31, RN34 a RN41, RN51 a RN58):
 * grade da sala, agenda acadêmica, salas livres, onde está a turma, uso e
 * aproveitamento das salas, reservas e eventualidades.
 *
 * O anexo da reserva (RF081) está em `documents.ts`, com os outros arquivos.
 */
import { eventualidadeSituacao, eventualidadeTipo, finalidade, reservaSituacao, serieTipo } from "@aloca/database/schema"
import { z } from "zod"

import type { OrigemDaSala } from "./allocation"
import { busca, data, id, paginacao, type ListaPaginada } from "./common"
import { tipoDeSala, type TipoDeSala } from "./registry"

const textoOpcional = z
  .string()
  .trim()
  .nullish()
  .transform((valor) => valor || null)

const turnoId = z.number().int().min(1)

const faixaIds = z
  .array(id)
  .min(1, "Marque ao menos uma faixa de horário.")
  .transform((ids) => [...new Set(ids)])

/** 1 é segunda-feira; 6, sábado. */
const diaDaSemana = z.number().int().min(1, "Escolha um dia de segunda a sábado.").max(6, "Escolha um dia de segunda a sábado.")

const participantes = z.number().int().positive("Informe um número maior que zero.")

const depoisDoInicio = { message: "A data final vem antes da inicial.", path: ["ate"] }

// ---------------------------------------------------------------------------
// Peças comuns
// ---------------------------------------------------------------------------

/** Uma faixa de horário, como a tela a mostra: "2ª aula da manhã, das 07:50 às 08:40". */
export interface FaixaResumida {
  id: number
  ordem: number
  turnoId: number
  turno: string
  inicio: string
  fim: string
}

export interface TurnoComAsFaixas {
  id: number
  nome: string
  faixas: FaixaResumida[]
}

export interface TurmaResumida {
  id: number
  nome: string
}

/** A sala como as telas de disponibilidade a mostram, com a capacidade e os defeitos (RN09, RN13). */
export interface SalaDaAgenda {
  id: number
  codigo: string
  bloco: { id: number; sigla: string }
  tipo: TipoDeSala
  /** `null` é capacidade desconhecida (RN10). */
  capacidade: number | null
  defeitos: string[]
}

/** Os usos que `uso_da_sala` devolve (glossário: Uso). */
export const TIPOS_DE_USO = ["aula", "troca_na_data", "remanejamento", "uso_fixo", "indisponivel", "reserva"] as const
export type TipoDeUso = (typeof TIPOS_DE_USO)[number]

export const ROTULO_DO_USO: Readonly<Record<TipoDeUso, string>> = {
  aula: "Aula",
  troca_na_data: "Troca de sala numa data",
  remanejamento: "Remanejamento de aula",
  uso_fixo: "Uso fixo não letivo",
  indisponivel: "Sala indisponível",
  reserva: "Reserva",
}

/** Um uso que já está na sala numa faixa, com a descrição para a tela. */
export interface UsoNaFaixa {
  faixa: FaixaResumida
  tipo: TipoDeUso
  /** O registro do uso: a aula, a eventualidade, o uso fixo, a indisponibilidade ou a reserva. */
  referenciaId: number
  /** "912C · Física", "Reserva: Evento (Coordenação de Hotelaria)". */
  descricao: string
}

/** Um uso da sala numa faixa da agenda acadêmica (RN52). Duas entradas na mesma faixa são conflito. */
export type UsoNaAgenda =
  | { tipo: "aula"; aulaId: number; turma: TurmaResumida; disciplina: string; origem: OrigemDaSala }
  /** A aula veio para esta sala só nesta data. */
  | { tipo: "troca_na_data"; eventualidadeId: number; turma: TurmaResumida; disciplina: string; salaDeOrigem: string | null; motivo: string }
  /** A aula veio de outra data ou faixa de horário. */
  | { tipo: "remanejamento"; eventualidadeId: number; turma: TurmaResumida; disciplina: string; de: { data: string; faixas: FaixaResumida[] }; motivo: string }
  | { tipo: "uso_fixo"; usoFixoId: number; atividade: string }
  | { tipo: "indisponivel"; indisponibilidadeId: number; motivo: string }
  | { tipo: "reserva"; reservaId: number; finalidade: Finalidade; responsavel: string; participantesPrevistos: number }

/**
 * Por que a faixa está livre, quando a grade teria uso: a eventualidade que
 * liberou a aula (RN34) ou a turma da sala de referência sem aula na sala (RN32).
 */
export type LiberacaoNaAgenda =
  | { tipo: "turma_fora"; eventualidadeId: number; turma: TurmaResumida; motivo: string }
  | { tipo: "aula_nao_ocorre"; eventualidadeId: number; turma: TurmaResumida; disciplina: string; motivo: string }
  | { tipo: "troca_na_data"; eventualidadeId: number; turma: TurmaResumida; disciplina: string; salaDestino: string | null; motivo: string }
  | {
      tipo: "remanejamento"
      eventualidadeId: number
      turma: TurmaResumida
      disciplina: string
      para: { data: string; sala: string | null; faixas: FaixaResumida[] }
      motivo: string
    }
  /** A turma da sala de referência não tem aula nesta faixa. */
  | { tipo: "aula_vaga"; turma: TurmaResumida }
  /** A turma da sala de referência tem aula em laboratório, fora da sala, em outra sala ou sem sala (RN32). */
  | {
      tipo: "turma_fora_da_sala"
      turma: TurmaResumida
      disciplina: string
      motivo: "laboratorio" | "disciplina_fora_da_sala" | "outra_sala" | "sem_sala"
      sala: string | null
    }

export const ROTULO_DA_LIBERACAO: Readonly<Record<LiberacaoNaAgenda["tipo"], string>> = {
  turma_fora: "Turma fora numa data",
  aula_nao_ocorre: "Aula que não vai ocorrer",
  troca_na_data: "Troca de sala numa data",
  remanejamento: "Aula remanejada",
  aula_vaga: "Aula vaga",
  turma_fora_da_sala: "Turma fora da sala",
}

export interface IndicadoresDaSala {
  /** Faixas da semana típica com aula ou uso fixo (RN37). */
  faixasComUso: number
  /** Dias da semana típica vezes as faixas de horário do semestre. */
  faixasDaSemana: number
  /** De 0 a 1 (RN37). */
  taxaDeUso: number
  /** De 0 a 1 (RN38); `null` sem aula de quantidade e capacidade conhecidas. */
  aproveitamento: number | null
}

// ---------------------------------------------------------------------------
// Grade da sala (UC28; RF010, RF014, RF068)
// ---------------------------------------------------------------------------

export const gradeDaSala = z.object({
  salaId: id,
  semestreId: id,
  /** A data em que se olha a grade, por causa das trocas a partir de uma data (RN23). Sem ela, hoje dentro do semestre. */
  naData: data.optional(),
})
export type PedidoDaGrade = z.input<typeof gradeDaSala>

export type UsoNaGrade = Extract<UsoNaAgenda, { tipo: "aula" | "uso_fixo" }>
export type LiberacaoNaGrade = Extract<LiberacaoNaAgenda, { tipo: "aula_vaga" | "turma_fora_da_sala" }>

/**
 * O que a faixa livre da grade da sala diz (RF068), na agenda e na placa: por que a turma da sala de
 * referência não está nela. A turma em laboratório e a disciplina fora da sala (Educação Física ou Arte,
 * pelo nome da disciplina) não se confundem.
 */
export function marcaDaFaixaLivre(l: LiberacaoNaGrade): { rotulo: string; detalhe: string } {
  if (l.tipo === "aula_vaga") return { rotulo: "Aula vaga", detalhe: l.turma.nome }
  switch (l.motivo) {
    case "laboratorio":
      return { rotulo: "Turma em laboratório", detalhe: `${l.turma.nome} · ${l.disciplina}` }
    case "disciplina_fora_da_sala":
      return { rotulo: l.disciplina, detalhe: `${l.turma.nome} · fora da sala` }
    case "outra_sala":
      return { rotulo: "Turma em outra sala", detalhe: `${l.turma.nome} · ${l.sala ?? l.disciplina}` }
    case "sem_sala":
      return { rotulo: "Aula sem sala", detalhe: `${l.turma.nome} · ${l.disciplina}` }
  }
}

/** Uma faixa de um dia da semana típica. */
export interface CelulaDaGrade {
  dia: number
  faixaId: number
  usos: UsoNaGrade[]
  livrePor: LiberacaoNaGrade[]
}

export interface TurnoDaGrade extends TurnoComAsFaixas {
  /** A atividade do uso fixo não letivo da sala no turno (RN33). */
  usoFixo: string | null
  /** O curso a que a sala se destina no turno (RN28). */
  destinacao: { id: number; sigla: string; nome: string } | null
}

/** Semana típica da sala: os usos regulares do semestre, sem reservas nem eventualidades. */
export interface GradeDaSala {
  sala: SalaDaAgenda & {
    andar: number
    situacao: "ativa" | "desativada"
    /** As indisponibilidades que tocam o semestre, em ordem (RN12). */
    indisponibilidades: { id: number; de: string; ate: string; motivo: string }[]
  }
  semestre: { id: number; codigo: string }
  naData: string
  /** Dias da semana típica: segunda a sexta, e o sábado quando o semestre tem aula nele. */
  dias: number[]
  turnos: TurnoDaGrade[]
  celulas: CelulaDaGrade[]
  indicadores: IndicadoresDaSala
}

// ---------------------------------------------------------------------------
// Agenda acadêmica (UC29; RF118; RN51, RN52)
// ---------------------------------------------------------------------------

export const agendaDoDia = z.object({
  data,
  turnoId: turnoId.optional(),
  blocoId: id.optional(),
  salaId: id.optional(),
  /** Só as salas em que a turma tem aula, ou que ela deixou livres, na data. */
  turmaId: id.optional(),
})
export type PedidoDaAgenda = z.input<typeof agendaDoDia>

export interface CelulaDaAgenda {
  faixaId: number
  usos: UsoNaAgenda[]
  livrePor: LiberacaoNaAgenda[]
}

export interface LinhaDaAgenda {
  sala: SalaDaAgenda
  celulas: CelulaDaAgenda[]
}

export interface AgendaDoDia {
  data: string
  /** 1 é segunda; 7, domingo. */
  diaDaSemana: number
  /** O semestre da data; `null` fora dos semestres cadastrados. */
  semestre: { id: number; codigo: string } | null
  /** O motivo, quando a data é dia sem aula (RN36, RN58). */
  diaSemAula: string | null
  /** A data já passou: só consulta (RN56). */
  soConsulta: boolean
  turnos: TurnoComAsFaixas[]
  salas: LinhaDaAgenda[]
}

// ---------------------------------------------------------------------------
// Salas livres (UC30; RF010, RF070, RF071)
// ---------------------------------------------------------------------------

export const MOTIVOS_DA_FAIXA_LIVRE = [
  "livre",
  "aula_vaga",
  "turma_fora_da_sala",
  "excecao",
  "troca_na_data",
  "remanejamento",
  "dia_sem_aula",
] as const
export type MotivoDaFaixaLivre = (typeof MOTIVOS_DA_FAIXA_LIVRE)[number]

/** Como no protótipo, na coluna "Por que está livre". */
export const ROTULO_DO_MOTIVO_DA_FAIXA_LIVRE: Readonly<Record<MotivoDaFaixaLivre, string>> = {
  livre: "livre",
  aula_vaga: "aula vaga",
  turma_fora_da_sala: "turma fora da sala",
  excecao: "exceção na data",
  troca_na_data: "troca de sala na data",
  remanejamento: "aula remanejada",
  dia_sem_aula: "dia sem aula",
}

/**
 * Busca numa data (RF071) ou num período (RF070): no período, a sala precisa
 * estar livre em todas as datas, ou só nas do dia da semana pedido.
 */
export const salasLivres = z
  .object({
    data: data.optional(),
    de: data.optional(),
    ate: data.optional(),
    diaSemana: diaDaSemana.optional(),
    faixaIds,
    /** Participantes previstos: a sala menor fica no fim da lista, marcada (RN39). */
    participantes: participantes.optional(),
    /**
     * Cadeiras no mínimo (RF070): a sala com menos sai da lista. A de capacidade desconhecida fica, no
     * fim e marcada, porque desconhecida não é zero (RN10).
     */
    cadeiras: participantes.optional(),
    blocoId: id.optional(),
    tipo: tipoDeSala.optional(),
    /** Itens de vistoria que precisam estar funcionando, como "Projetor" (RF070). */
    itens: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((p, ctx) => {
    if (p.data && (p.de || p.ate)) ctx.addIssue({ code: "custom", message: "Busque por uma data ou por um período, não pelos dois.", path: ["data"] })
    else if (!p.data && !(p.de && p.ate)) ctx.addIssue({ code: "custom", message: "Informe a data ou o período.", path: ["data"] })
    if (p.de && p.ate && p.ate < p.de) ctx.addIssue({ code: "custom", ...depoisDoInicio })
  })
export type PedidoDeSalasLivres = z.input<typeof salasLivres>

export interface SalaLivre {
  sala: SalaDaAgenda
  /** Cabem os participantes (ou as cadeiras pedidas); `null` quando a capacidade ou o pedido são desconhecidos. */
  cabe: boolean | null
  /** Por que as faixas estão livres; só na busca por data. */
  motivos: MotivoDaFaixaLivre[]
}

export interface SalasLivres {
  /** As datas conferidas. */
  datas: string[]
  diasSemAula: { data: string; motivo: string }[]
  faixas: FaixaResumida[]
  /** As que comportam os participantes primeiro, da menor para a maior capacidade. */
  salas: SalaLivre[]
}

// ---------------------------------------------------------------------------
// Onde está a turma (UC31; RF072)
// ---------------------------------------------------------------------------

export const ondeEstaATurma = z.object({ turmaId: id, data })

export const SITUACOES_DA_OCORRENCIA = [
  "na_sala",
  "fora_da_sala",
  "sem_sala",
  "troca_na_data",
  "remanejada",
  "nao_ocorre",
  "turma_fora",
  "chega_remanejada",
] as const
export type SituacaoDaOcorrencia = (typeof SITUACOES_DA_OCORRENCIA)[number]

export const ROTULO_DA_SITUACAO_DA_OCORRENCIA: Readonly<Record<SituacaoDaOcorrencia, string>> = {
  na_sala: "Na sala",
  fora_da_sala: "Fora da sala",
  sem_sala: "Sem sala",
  troca_na_data: "Em outra sala só nesta data",
  remanejada: "Remanejada para outra data ou faixa de horário",
  nao_ocorre: "Aula que não vai ocorrer",
  turma_fora: "Turma fora numa data",
  chega_remanejada: "Remanejada para esta data",
}

export interface OcorrenciaDaTurma {
  /** A aula da grade; `null` na aula que chega remanejada de outra data. */
  aulaId: number | null
  disciplina: string
  faixas: FaixaResumida[]
  situacao: SituacaoDaOcorrencia
  /** Onde a turma está nessas faixas: a sala, ou as duas da turma dividida. */
  salas: { id: number; codigo: string }[]
  /** A aula não usa a sala de referência (RN32). */
  foraDaSala: "laboratorio" | "disciplina_fora_da_sala" | null
  eventualidade: { id: number; tipo: TipoDeEventualidade; motivo: string } | null
  /** Na aula remanejada, para onde foi; na que chega, de onde veio. */
  remanejamento: { data: string; faixas: FaixaResumida[]; sala: string | null } | null
}

export interface OndeEstaATurma {
  turma: { id: number; nome: string; turno: { id: number; nome: string } }
  data: string
  diaSemAula: string | null
  soConsulta: boolean
  ocorrencias: OcorrenciaDaTurma[]
}

// ---------------------------------------------------------------------------
// Uso e aproveitamento da capacidade das salas (UC32; RF073; RN37, RN38)
// ---------------------------------------------------------------------------

export const usoDasSalas = z.object({
  semestreId: id,
  tipo: tipoDeSala.optional(),
  blocoId: id.optional(),
  /** A data da semana típica. Sem ela, hoje dentro do semestre. */
  naData: data.optional(),
})
export type PedidoDeUso = z.input<typeof usoDasSalas>

export interface UsoDaSalaNoSemestre {
  sala: SalaDaAgenda
  indicadores: IndicadoresDaSala
}

export interface UsoDasSalas {
  semestre: { id: number; codigo: string }
  naData: string
  dias: number[]
  /** Faixas da semana típica de cada sala: dias vezes faixas do semestre. */
  faixasDaSemana: number
  /** Da maior para a menor taxa de uso. */
  salas: UsoDaSalaNoSemestre[]
  /** Média da taxa de uso das salas da lista (RN37). */
  taxaDeUsoMedia: number | null
  /** Do semestre, com todas as salas ativas (RN38). */
  aproveitamento: number | null
  turmasAcimaDaCapacidade: number
  /** Quantidade de alunos considerada abaixo do limite da capacidade (RN26). */
  turmasComSobra: { turma: TurmaResumida; quantidade: number; sala: { codigo: string; capacidade: number } }[]
  /** De 0,10 a 0,90 (RN26). */
  limiteSobraCadeiras: number
}

// ---------------------------------------------------------------------------
// Reservas (UC34, UC39; RF074 a RF080; RN11, RN12, RN31, RN35, RN39, RN41, RN56)
// ---------------------------------------------------------------------------

export const FINALIDADES = finalidade.enumValues
export type Finalidade = (typeof FINALIDADES)[number]

export const ROTULO_DA_FINALIDADE: Readonly<Record<Finalidade, string>> = {
  aula_extra: "Aula extra",
  reposicao: "Reposição",
  evento: "Evento",
  outra: "Outra",
}

export const SITUACOES_DA_RESERVA = reservaSituacao.enumValues
export type SituacaoDaReserva = (typeof SITUACOES_DA_RESERVA)[number]

export const ROTULO_DA_SITUACAO_DA_RESERVA: Readonly<Record<SituacaoDaReserva, string>> = {
  ativa: "Ativa",
  cancelada: "Cancelada",
}

export const TIPOS_DE_SERIE = serieTipo.enumValues
export type TipoDeSerie = (typeof TIPOS_DE_SERIE)[number]

export const ROTULO_DO_TIPO_DE_SERIE: Readonly<Record<TipoDeSerie, string>> = {
  toda_semana: "Toda semana",
  datas_avulsas: "Datas avulsas",
}

/** Uma data (RF074), toda semana entre duas datas (RF077) ou datas avulsas (RF079). */
export const quandoDaReserva = z.discriminatedUnion("repeticao", [
  z.object({ repeticao: z.literal("uma_data"), data }),
  /** O dia da semana é o da primeira data. */
  z.object({ repeticao: z.literal("toda_semana"), de: data, ate: data }).refine((q) => q.ate >= q.de, depoisDoInicio),
  z.object({
    repeticao: z.literal("datas_avulsas"),
    datas: z
      .array(data)
      .transform((datas) => [...new Set(datas)].sort((a, b) => a.localeCompare(b)))
      .refine((datas) => datas.length >= 2, "Inclua ao menos duas datas. Para uma data só, use Uma data."),
  }),
])
export type QuandoDaReserva = z.input<typeof quandoDaReserva>

/** Do responsável, só nome, vínculo e contato institucionais (RNF015). */
const dadosDaReserva = {
  responsavelNome: z.string().trim().min(1, "Diga quem pediu a reserva: a pessoa ou o setor."),
  responsavelVinculo: z.string().trim().min(1, "Diga o vínculo do responsável, como docente ou setor do campus."),
  /** Ramal ou e-mail do IFAL. */
  responsavelContato: textoOpcional,
  finalidade: z.enum(FINALIDADES),
  participantesPrevistos: participantes,
  /** Confirmação explícita quando os participantes passam da capacidade da sala (RN39). */
  confirmarCapacidade: z.boolean().default(false),
}

export const previaDaReserva = z.object({
  salaId: id,
  faixaIds,
  quando: quandoDaReserva,
  participantesPrevistos: participantes.optional(),
})
export type PedidoDePreviaDaReserva = z.input<typeof previaDaReserva>

export const registrarReserva = z.object({
  salaId: id,
  faixaIds,
  quando: quandoDaReserva,
  /** As datas com uso que ficam de fora da série (RF078). */
  retirar: z.array(data).default([]),
  /** As datas com uso que vão para outra sala, só nelas (RF078). */
  outraSala: z.array(z.object({ data, salaId: id })).default([]),
  ...dadosDaReserva,
})
export type RegistrarReserva = z.input<typeof registrarReserva>

/**
 * Alteração de uma data, que sai da série, como no protótipo; ou das datas da
 * série de hoje em diante, que mantêm cada uma a sua data (RF080).
 */
export const alterarReserva = z.discriminatedUnion("escopo", [
  z.object({ escopo: z.literal("data"), id, salaId: id, data, faixaIds, ...dadosDaReserva }),
  z.object({ escopo: z.literal("serie"), id, salaId: id, faixaIds, ...dadosDaReserva }),
])
export type AlterarReserva = z.input<typeof alterarReserva>

export const previaDaAlteracao = z.discriminatedUnion("escopo", [
  z.object({ escopo: z.literal("data"), id, salaId: id, data, faixaIds, participantesPrevistos: participantes.optional() }),
  z.object({ escopo: z.literal("serie"), id, salaId: id, faixaIds, participantesPrevistos: participantes.optional() }),
])
export type PedidoDePreviaDaAlteracao = z.input<typeof previaDaAlteracao>

const motivoDoCancelamento = z.string().trim().min(1, "Diga o motivo do cancelamento.")

/** A reserva cancelada fica no histórico com o motivo (RN41). */
export const cancelarReserva = z.object({ id, motivo: motivoDoCancelamento })
/** Cancela as datas da série de hoje em diante (RF080). */
export const cancelarSerie = z.object({ serieId: id, motivo: motivoDoCancelamento })

export const listarReservas = paginacao
  .extend({
    situacao: z.enum(SITUACOES_DA_RESERVA).optional(),
    /** Sala ou responsável. */
    busca,
    de: data.optional(),
    ate: data.optional(),
    turnoId: turnoId.optional(),
    finalidade: z.enum(FINALIDADES).optional(),
    salaId: id.optional(),
    semestreId: id.optional(),
  })
  .refine((f) => !f.de || !f.ate || f.de <= f.ate, depoisDoInicio)
export type FiltrosDasReservas = z.input<typeof listarReservas>

export const daReserva = z.object({ id })

export interface SerieDaReserva {
  id: number
  tipo: TipoDeSerie
  /** "Toda quarta de 22/04 a 13/05" ou "Datas avulsas: 10/03, 24/03 e 02/04". */
  rotulo: string
}

export interface ReservaDaLista {
  id: number
  data: string
  sala: { id: number; codigo: string }
  faixas: FaixaResumida[]
  responsavel: { nome: string; vinculo: string; contato: string | null }
  finalidade: Finalidade
  participantesPrevistos: number
  /** Os participantes passam da capacidade, com confirmação (RN39). */
  acimaDaCapacidadeConfirmada: boolean
  situacao: SituacaoDaReserva
  cancelamento: { motivo: string; em: string; por: string } | null
  serie: SerieDaReserva | null
  autorizacaoAnexada: boolean
  /** Ativa e com data que não passou: ainda pode ser alterada ou cancelada (RN56). */
  podeMudar: boolean
}

export interface ListaDeReservas extends ListaPaginada<ReservaDaLista> {
  /** Quantas reservas de cada situação, com os outros filtros. */
  porSituacao: Record<SituacaoDaReserva, number>
}

export interface ReservaDetalhada extends ReservaDaLista {
  capacidade: number | null
  defeitos: string[]
  registradaEm: string
  /** As outras datas da série, em ordem. */
  outrasDatasDaSerie: { id: number; data: string; sala: string; situacao: SituacaoDaReserva }[]
}

export interface DataDaPrevia {
  data: string
  /** A sala não tem outro uso nas faixas pedidas (RN31). */
  livre: boolean
  conflitos: UsoNaFaixa[]
  diaSemAula: string | null
  /** Na data com uso: as salas livres nas mesmas faixas, para usar só nela (RF078). */
  outrasSalas: { id: number; codigo: string; capacidade: number | null }[]
}

/** O que a reserva faria, sem gravar (RNF007). */
export interface PreviaDaReserva {
  sala: SalaDaAgenda
  faixas: FaixaResumida[]
  datas: DataDaPrevia[]
  livres: number
  capacidade: { participantes: number | null; capacidade: number | null; situacao: "cabe" | "acima" | "desconhecida" }
  /** Pede `confirmarCapacidade` para gravar (RN39). */
  precisaConfirmar: boolean
  avisos: string[]
}

export interface ReservasGravadas {
  reservas: ReservaDaLista[]
  serie: SerieDaReserva | null
  /** As datas que ficaram de fora (RF078). */
  retiradas: string[]
}

// ---------------------------------------------------------------------------
// Eventualidades (UC29, UC33, UC35 a UC38; RF082 a RF084, RF119 a RF122;
// RN34, RN35, RN40, RN51 a RN58)
// ---------------------------------------------------------------------------

export const TIPOS_DE_EVENTUALIDADE = eventualidadeTipo.enumValues
export type TipoDeEventualidade = (typeof TIPOS_DE_EVENTUALIDADE)[number]

export const ROTULO_DO_TIPO_DE_EVENTUALIDADE: Readonly<Record<TipoDeEventualidade, string>> = {
  turma_fora: "Turma fora numa data",
  aula_nao_ocorre: "Aula que não vai ocorrer",
  troca_na_data: "Troca de sala numa data",
  remanejamento: "Remanejamento de aula",
}

export const SITUACOES_DA_EVENTUALIDADE = eventualidadeSituacao.enumValues
export type SituacaoDaEventualidade = (typeof SITUACOES_DA_EVENTUALIDADE)[number]

export const ROTULO_DA_SITUACAO_DA_EVENTUALIDADE: Readonly<Record<SituacaoDaEventualidade, string>> = {
  ativa: "Ativa",
  desfeita: "Desfeita",
}

const motivo = z.string().trim().min(1, "Diga o motivo, como visita técnica ou docente em capacitação.")

/**
 * A eventualidade vale só na data e liga-se à ocorrência: a aula, a data e as
 * faixas originais (RN35, RN53). A aula vem da agenda; `faixaIds` são as
 * faixas da aula que mudam.
 */
export const registrarEventualidade = z.discriminatedUnion("tipo", [
  /** A turma não estará na sala no turno; sem `turnoId`, o turno da turma (RF082, decisão 15). */
  z.object({ tipo: z.literal("turma_fora"), turmaId: id, data, turnoId: turnoId.optional(), motivo }),
  /** Só as faixas dessas aulas ficam livres (RF083). */
  z.object({ tipo: z.literal("aula_nao_ocorre"), aulaId: id, data, faixaIds, motivo }),
  /** A aula vai para outra sala só nesta data (RF120). */
  z.object({ tipo: z.literal("troca_na_data"), aulaId: id, data, faixaIds, salaId: id, motivo }),
  /** A aula vai para outra data ou faixa do semestre, na sala de destino (RF121). */
  z.object({
    tipo: z.literal("remanejamento"),
    aulaId: id,
    data,
    faixaIds,
    dataDestino: data,
    faixaDestinoIds: faixaIds,
    salaId: id,
    motivo,
  }),
])
export type RegistrarEventualidade = z.input<typeof registrarEventualidade>

export const eventualidadesDoPeriodo = z
  .object({
    de: data,
    ate: data,
    /** As que liberam a sala ou trazem aula para ela. */
    salaId: id.optional(),
    turmaId: id.optional(),
    tipo: z.enum(TIPOS_DE_EVENTUALIDADE).optional(),
    situacao: z.enum(SITUACOES_DA_EVENTUALIDADE).optional(),
    /** Turma ou motivo. */
    busca,
  })
  .refine((f) => f.de <= f.ate, depoisDoInicio)
export type FiltrosDasEventualidades = z.input<typeof eventualidadesDoPeriodo>

export const daEventualidade = z.object({ id })

/** Só o motivo muda: a data, a turma e as faixas pedem desfazer e registrar outra (UC35). */
export const alterarMotivoDaEventualidade = z.object({ id, motivo })
export type AlterarMotivoDaEventualidade = z.input<typeof alterarMotivoDaEventualidade>

export const desfazerEventualidade = z.object({
  id,
  /**
   * Os usos que a prévia mostrou nas faixas que a aula volta a ocupar (RN40),
   * cada um com a sala e a faixa. Desfazer com eles à vista é a confirmação; um
   * uso que a prévia não mostrou, ou que passou para outra sala ou faixa (uma
   * reserva alterada mantém o id), recusa o desfazer.
   */
  conflitosVistos: z.array(z.object({ tipo: z.enum(TIPOS_DE_USO), referenciaId: id, salaId: id, faixaId: id })).default([]),
})
export type DesfazerEventualidade = z.input<typeof desfazerEventualidade>

export interface EventualidadeDaLista {
  id: number
  tipo: TipoDeEventualidade
  situacao: SituacaoDaEventualidade
  motivo: string
  /** A data original da ocorrência ou da turma fora. */
  data: string
  turma: TurmaResumida
  turno: { id: number; nome: string }
  /** A disciplina da aula; `null` na turma fora. */
  disciplina: string | null
  /** As faixas originais; vazio na turma fora, que vale para o turno inteiro. */
  faixas: FaixaResumida[]
  /** A sala que a aula, ou a turma, deixa livre na data. */
  salaLiberada: { id: number; codigo: string } | null
  salaDestino: { id: number; codigo: string } | null
  dataDestino: string | null
  faixasDestino: FaixaResumida[]
  /** Ativa, mas sem a ocorrência na grade de hoje: é pendência (RN57). */
  semOcorrencia: boolean
  registrada: { em: string; por: string }
  desfeita: { em: string; por: string } | null
  /** Ativa e com data que não passou (RN56). */
  podeDesfazer: boolean
}

export interface EventualidadesDoPeriodo {
  diasSemAula: { data: string; motivo: string }[]
  indisponibilidades: { id: number; sala: { id: number; codigo: string }; de: string; ate: string; motivo: string }[]
  /** Ativas e desfeitas, em ordem de data. */
  eventualidades: EventualidadeDaLista[]
  /** As reservas ativas do período, também eventualidades no glossário. */
  reservas: ReservaDaLista[]
}

/** O que desfazer a eventualidade faz, sem gravar (RF084, RN40). */
export interface PreviaDoDesfazer {
  eventualidade: EventualidadeDaLista
  /** As aulas que voltam a usar a sala na data. */
  voltam: { turma: TurmaResumida; disciplina: string; sala: { id: number; codigo: string } | null; faixas: FaixaResumida[] }[]
  /** Os usos que já estão nas faixas que a aula volta a ocupar. */
  conflitos: (UsoNaFaixa & { sala: { id: number; codigo: string } })[]
  /** Pede `conflitosVistos` para desfazer (RN40). */
  precisaConfirmar: boolean
  aviso: string | null
}
