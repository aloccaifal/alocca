/**
 * Tipos enumerados do banco (plano do banco, D7).
 *
 * Os valores são os do glossário, sem acento e em `snake_case`. As telas mostram
 * os rótulos em português de um mapa único de rótulos, não estes valores.
 */
import { pgEnum } from "drizzle-orm/pg-core"

// Tempo
export const semestreSituacao = pgEnum("semestre_situacao", ["em_preparacao", "de_trabalho", "encerrado"])

// Estrutura acadêmica e horário oficial
export const nivelEnsino = pgEnum("nivel_ensino", ["tecnico_integrado", "subsequente", "proeja", "superior"])
export const cursoSituacao = pgEnum("curso_situacao", ["ativo", "inativo"])
export const turmaOrigemCadastro = pgEnum("turma_origem_cadastro", ["horario_oficial", "manual"])
export const formatoImportacao = pgEnum("formato_importacao", ["pdf", "planilha"])

// Campus e vistoria
export const salaTipo = pgEnum("sala_tipo", ["convencional", "laboratorio"])
export const salaSituacao = pgEnum("sala_situacao", ["ativa", "desativada"])
export const vistoriaSituacao = pgEnum("vistoria_situacao", ["rascunho", "concluida"])

// Alocação
export const origemSala = pgEnum("origem_sala", ["sala_referencia", "ajuste_disciplina", "horario_oficial", "encaixe"])

// Reservas
export const serieTipo = pgEnum("serie_tipo", ["toda_semana", "datas_avulsas"])
export const finalidade = pgEnum("finalidade", ["aula_extra", "reposicao", "evento", "outra"])
export const reservaSituacao = pgEnum("reserva_situacao", ["ativa", "cancelada"])

// Eventualidades
export const eventualidadeTipo = pgEnum("eventualidade_tipo", [
  "turma_fora",
  "aula_nao_ocorre",
  "troca_na_data",
  "remanejamento",
])
export const eventualidadeSituacao = pgEnum("eventualidade_situacao", ["ativa", "desfeita"])

// Acesso e histórico
export const areaSistema = pgEnum("area_sistema", [
  "semestres",
  "cadastros",
  "vistoria",
  "horario_oficial",
  "alocacao",
  "disponibilidade_e_reservas",
  "mapa_de_salas",
  "administracao",
])
export const nivelPermissao = pgEnum("nivel_permissao", ["sem_acesso", "consultar", "consultar_e_alterar"])
export const acaoHistorico = pgEnum("acao_historico", ["inclusao", "alteracao", "exclusao"])

type Valores<E extends { enumValues: readonly string[] }> = E["enumValues"][number]

export type SemestreSituacao = Valores<typeof semestreSituacao>
export type NivelEnsino = Valores<typeof nivelEnsino>
export type CursoSituacao = Valores<typeof cursoSituacao>
export type TurmaOrigemCadastro = Valores<typeof turmaOrigemCadastro>
export type FormatoImportacao = Valores<typeof formatoImportacao>
export type SalaTipo = Valores<typeof salaTipo>
export type SalaSituacao = Valores<typeof salaSituacao>
export type VistoriaSituacao = Valores<typeof vistoriaSituacao>
export type OrigemSala = Valores<typeof origemSala>
export type SerieTipo = Valores<typeof serieTipo>
export type Finalidade = Valores<typeof finalidade>
export type ReservaSituacao = Valores<typeof reservaSituacao>
export type EventualidadeTipo = Valores<typeof eventualidadeTipo>
export type EventualidadeSituacao = Valores<typeof eventualidadeSituacao>
export type AreaSistema = Valores<typeof areaSistema>
export type NivelPermissao = Valores<typeof nivelPermissao>
export type AcaoHistorico = Valores<typeof acaoHistorico>
