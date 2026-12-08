/**
 * Tradução das recusas do banco para quem usa o sistema.
 *
 * O banco é a última palavra sobre as regras: unicidade, `check`, exclusão,
 * chaves estrangeiras e o autor do histórico. Quando ele recusa uma gravação,
 * `traduzirRecusa` troca o erro do PostgreSQL por uma mensagem em português,
 * com a regra quando há. O mapa é pelo nome da restrição, que é fixo no schema
 * (convenção da fase 1).
 *
 * ```ts
 * try {
 *   await comAutor(banco(), usuarioId, (tx) => tx.insert(sala).values(nova))
 * } catch (erro) {
 *   const recusa = traduzirRecusa(erro)
 *   if (recusa) return { erro: recusa.mensagem }
 *   throw erro
 * }
 * ```
 */
import { getTableName, is } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"

import * as schema from "./schema"

/** O que dizer quando uma restrição recusa a gravação. */
export interface Motivo {
  mensagem: string
  /** Regra de negócio, requisito ou decisão do modelo, como "RN31". */
  regra?: string
}

/** Uma recusa do banco, já traduzida. */
export interface Recusa extends Motivo {
  /** Código do erro no PostgreSQL (SQLSTATE), como `23505` para unicidade. */
  codigo: string
  /** Nome da restrição ou do índice que recusou, quando há. */
  restricao?: string
}

/** Mensagens das restrições de unicidade, `check` e exclusão, e dos índices únicos. */
export const MOTIVOS: Readonly<Record<string, Motivo>> = {
  // Tempo
  semestre_codigo_key: { mensagem: "Já existe um semestre com esse código." },
  semestre_codigo_check: { mensagem: "O código do semestre segue o formato ano.número, como 2026.1." },
  semestre_check: { mensagem: "O fim do semestre precisa ser depois do início." },
  semestre_daterange_excl: { mensagem: "O período se cruza com o de outro semestre." },
  semestre_um_de_trabalho: { mensagem: "Só um semestre pode ser o semestre de trabalho.", regra: "decisão 19" },
  ano_letivo_tecnico_check: { mensagem: "O ano letivo do técnico precisa de dois semestres diferentes." },
  ano_letivo_tecnico_primeiro_semestre_id_key: { mensagem: "Esse semestre já está em outro ano letivo do técnico." },
  ano_letivo_tecnico_segundo_semestre_id_key: { mensagem: "Esse semestre já está em outro ano letivo do técnico." },
  dia_sem_aula_semestre_id_data_key: { mensagem: "Essa data já é dia sem aula no semestre.", regra: "RN36" },
  turno_pkey: { mensagem: "Esse turno já existe." },
  turno_nome_key: { mensagem: "Já existe um turno com esse nome." },
  turno_ordem_key: { mensagem: "Já existe um turno nessa ordem." },
  faixa_horario_semestre_id_turno_id_ordem_key: { mensagem: "O turno já tem essa faixa de horário no semestre." },
  faixa_horario_ordem_check: { mensagem: "A faixa de horário vai da 1ª à 8ª do turno." },
  faixa_horario_check: { mensagem: "O fim da faixa de horário precisa ser depois do início." },
  faixa_padrao_turno_id_ordem_key: { mensagem: "O turno já tem essa faixa de horário padrão." },
  faixa_padrao_ordem_check: { mensagem: "A faixa de horário vai da 1ª à 8ª do turno." },
  faixa_padrao_check: { mensagem: "O fim da faixa de horário precisa ser depois do início." },

  // Estrutura acadêmica e horário oficial
  curso_sigla_key: { mensagem: "Já existe um curso com essa sigla." },
  disciplina_nome_no_curso: { mensagem: "O curso já tem uma disciplina com esse nome.", regra: "RF024" },
  disciplina_fora_nome: { mensagem: "Essa disciplina fora da sala já está cadastrada.", regra: "decisão 13" },
  docente_nome: { mensagem: "Já existe um docente com esse nome." },
  turma_nome_no_semestre: { mensagem: "Já existe uma turma com esse nome no semestre.", regra: "RN07" },
  turma_check: { mensagem: "A turma de origem não pode ser a própria turma." },
  turma_vagas_ofertadas_check: { mensagem: "As vagas ofertadas não podem ser negativas." },
  turma_aprovados_turma_origem_check: { mensagem: "Os aprovados da turma de origem não podem ser negativos." },
  turma_repetentes_no_ano_check: { mensagem: "Os repetentes no ano não podem ser negativos." },
  turma_estimativa_alunos_check: { mensagem: "A estimativa de alunos não pode ser negativa." },
  disciplina_turma_turma_id_disciplina_id_key: { mensagem: "A turma já tem essa disciplina." },
  disciplina_turma_quantidade_alunos_check: { mensagem: "A quantidade de alunos da disciplina precisa ser maior que zero." },
  disciplina_turma_docente_pkey: { mensagem: "O docente já está nessa disciplina da turma." },
  versao_horario_semestre_id_numero_key: { mensagem: "Essa versão do horário já existe no semestre. Tente de novo." },
  versao_horario_numero_check: { mensagem: "O número da versão do horário começa em 1." },
  aula_dia_semana_check: { mensagem: "O dia da semana da aula vai de segunda a sábado." },
  aula_check: { mensagem: "O fim da vigência da aula não pode ser antes do início." },
  aula_faixa_pkey: { mensagem: "A aula já tem essa faixa de horário." },
  aula_docente_pkey: { mensagem: "A aula já tem esse docente." },

  // Campus e vistoria
  bloco_sigla_key: { mensagem: "Já existe um bloco com essa sigla." },
  bloco_sigla_check: { mensagem: "A sigla do bloco fica em maiúsculas." },
  sala_codigo_key: { mensagem: "Já existe uma sala com esse código.", regra: "RN06" },
  sala_codigo_check: { mensagem: "O código da sala fica em maiúsculas.", regra: "RN06" },
  sala_nome_no_horario_key: { mensagem: "Outra sala já usa esse nome no horário oficial.", regra: "RF029" },
  indisponibilidade_sala_check: { mensagem: "O fim da indisponibilidade não pode ser antes do início." },
  indisponibilidade_sala_sala_id_daterange_excl: {
    mensagem: "A sala já tem indisponibilidade num período que se cruza com esse.",
    regra: "RN12",
  },
  item_vistoria_nome: { mensagem: "Já existe um item de vistoria com esse nome." },
  vistoria_sala_id_semestre_id_key: { mensagem: "A sala já tem vistoria nesse semestre." },
  vistoria_cadeiras_presentes_check: { mensagem: "As cadeiras presentes não podem ser negativas." },
  vistoria_cadeiras_com_problema_check: { mensagem: "As cadeiras com problema não podem ser negativas." },
  vistoria_cadeiras_nao_verificadas_check: { mensagem: "As cadeiras não verificadas não podem ser negativas." },
  vistoria_check: { mensagem: "As cadeiras com problema e as não verificadas não podem passar das presentes." },
  vistoria_check1: { mensagem: "A vistoria concluída precisa do momento da conclusão." },
  vistoria_check2: {
    mensagem: "Para concluir a vistoria, conte as cadeiras presentes e verifique todas.",
    regra: "RN50",
  },
  item_vistoriado_pkey: { mensagem: "O item já foi contado nessa vistoria." },
  item_vistoriado_total_presente_check: { mensagem: "O total presente do item não pode ser negativo." },
  item_vistoriado_com_problema_check: { mensagem: "A quantidade com problema não pode ser negativa." },
  item_vistoriado_nao_verificados_check: { mensagem: "A quantidade não verificada não pode ser negativa." },
  item_vistoriado_check: { mensagem: "Os itens com problema e os não verificados não podem passar do total presente." },

  // Alocação e usos do semestre
  alocacao_check: { mensagem: "O fim da vigência da alocação não pode ser antes do início." },
  alocacao_aula_id_sala_id_daterange_excl: {
    mensagem: "A aula já está nessa sala num período que se cruza com esse.",
    regra: "RN23",
  },
  turma_sala_referencia_check: { mensagem: "O fim da vigência da sala de referência não pode ser antes do início." },
  turma_sala_referencia_turma_id_daterange_excl: {
    mensagem: "A turma já tem sala de referência num período que se cruza com esse.",
    regra: "RN23",
  },
  uso_fixo_semestre_id_sala_id_turno_id_key: { mensagem: "A sala já tem uso fixo não letivo nesse turno do semestre." },
  destinacao_semestre_id_sala_id_turno_id_key: { mensagem: "A sala já tem destinação nesse turno do semestre." },
  configuracao_pkey: { mensagem: "A configuração tem uma linha só." },
  configuracao_id_check: { mensagem: "A configuração tem uma linha só." },
  configuracao_limite_sobra_cadeiras_check: {
    mensagem: "O percentual da sobra de cadeiras vai de 10% a 90%.",
    regra: "RN26",
  },

  // Reservas
  reserva_recorrente_check: { mensagem: "A reserva recorrente de toda semana precisa do dia da semana e do período." },
  reserva_recorrente_check1: { mensagem: "O fim da reserva recorrente não pode ser antes do início." },
  reserva_recorrente_dia_semana_check: { mensagem: "O dia da semana vai de segunda a sábado." },
  reserva_participantes_previstos_check: { mensagem: "Os participantes previstos precisam ser mais que zero." },
  reserva_check: { mensagem: "Para cancelar a reserva, informe o motivo.", regra: "RN41" },
  reserva_faixa_pkey: { mensagem: "A reserva já tem essa faixa de horário." },
  reserva_faixa_um_uso: {
    mensagem: "Conflito: a sala já está reservada nessa data e faixa de horário.",
    regra: "RN31",
  },

  // Eventualidades
  eventualidade_check: { mensagem: "Para desfazer a eventualidade, informe quem desfez e quando.", regra: "RN55" },
  eventualidade_check1: {
    mensagem:
      "Faltam dados para esse tipo de eventualidade. Turma fora da sala pede a turma e o turno; troca de sala numa data, a sala de destino; remanejamento de aula, a sala e a data de destino.",
  },
  turma_fora_uma_ativa: { mensagem: "A turma já está fora da sala nesse turno e data.", regra: "decisão 15" },
  eventualidade_ocorrencia_pkey: { mensagem: "A eventualidade já tem essa faixa de horário." },
  eventualidade_uma_ativa: {
    mensagem: "Essa aula já tem uma eventualidade ativa nessa data e faixa de horário.",
    regra: "RN54",
  },
  eventualidade_faixa_destino_pkey: { mensagem: "O remanejamento de aula já tem essa faixa de destino." },

  // Divulgação, acesso e histórico
  versao_mapa_semestre_id_numero_key: { mensagem: "Essa versão do mapa já existe no semestre. Tente de novo." },
  versao_mapa_numero_check: { mensagem: "O número da versão do mapa começa em 1." },
  versao_mapa_item_pkey: { mensagem: "A versão do mapa já tem essa sala nesse turno." },
  usuario_login: { mensagem: "Já existe um usuário com esse login." },
  usuario_email: { mensagem: "Já existe um usuário com esse e-mail." },
  papel_nome_key: { mensagem: "Já existe um papel com esse nome." },
  permissao_pkey: { mensagem: "O papel já tem permissão definida para essa área." },
  usuario_papel_pkey: { mensagem: "O usuário já tem esse papel." },
}

/**
 * Chaves estrangeiras com mensagem própria. As outras usam a tabela que ainda
 * guarda o registro (`USADO_EM`).
 */
export const MOTIVOS_DE_EXCLUSAO: Readonly<Record<string, Motivo>> = {
  sala_bloco_id_fkey: { mensagem: "O bloco tem salas e não pode ser excluído.", regra: "RN08" },
}

/** Onde um registro ainda é usado, pela tabela que tem a chave estrangeira. */
export const USADO_EM: Readonly<Record<string, string>> = {
  alocacao: "em alocações",
  ano_letivo_tecnico: "num ano letivo do técnico",
  aula: "em aulas",
  aula_docente: "em aulas",
  aula_faixa: "em aulas",
  conta: "na conta de acesso do usuário",
  curso: "em cursos",
  destinacao: "em destinações",
  dia_sem_aula: "em dias sem aula",
  disciplina: "em disciplinas",
  disciplina_turma: "em disciplinas da turma",
  disciplina_turma_docente: "em disciplinas da turma",
  eventualidade: "em eventualidades",
  eventualidade_faixa_destino: "em eventualidades",
  eventualidade_ocorrencia: "em eventualidades",
  faixa_horario: "em faixas de horário",
  faixa_padrao: "nas faixas de horário padrão",
  indisponibilidade_sala: "em indisponibilidades",
  item_vistoriado: "em vistorias",
  permissao: "em permissões",
  registro_historico: "no histórico",
  reserva: "em reservas",
  reserva_faixa: "em reservas",
  sala: "em salas",
  sessao: "em sessões de acesso",
  turma: "em turmas",
  turma_sala_referencia: "na sala de referência de turmas",
  uso_fixo: "em usos fixos não letivos",
  usuario_papel: "em papéis de usuários",
  versao_horario: "em versões do horário",
  versao_mapa: "em versões do mapa",
  versao_mapa_item: "em versões do mapa",
  vistoria: "em vistorias",
}

/** Tabela que tem cada chave estrangeira, tirada do schema. */
export const TABELA_DA_CHAVE: ReadonlyMap<string, string> = new Map(
  (Object.values(schema) as unknown[])
    .filter((valor): valor is PgTable => is(valor, PgTable))
    .flatMap((tabela) => getTableConfig(tabela).foreignKeys.map((fk) => [fk.getName(), getTableName(tabela)] as const)),
)

/** Os campos que o PostgreSQL manda num erro, nos dois drivers (node-postgres e PGlite). */
interface ErroDoPostgres {
  code: string
  message: string
  constraint?: string
  column?: string
  detail?: string
}

/** Acha o erro do PostgreSQL dentro do erro recebido. O Drizzle o guarda em `cause`. */
function erroDoPostgres(erro: unknown): ErroDoPostgres | null {
  for (let e: unknown = erro, voltas = 0; e && typeof e === "object" && voltas < 5; voltas++) {
    const candidato = e as Partial<ErroDoPostgres> & { cause?: unknown }
    if (typeof candidato.code === "string" && /^[0-9A-Z]{5}$/.test(candidato.code)) return candidato as ErroDoPostgres
    e = candidato.cause
  }
  return null
}

/**
 * Traduz a recusa do banco. Devolve `null` quando o erro não é uma recusa de
 * regra (falha de conexão, erro de programação), e aí quem chamou deve deixar
 * o erro seguir.
 */
export function traduzirRecusa(erro: unknown): Recusa | null {
  const pg = erroDoPostgres(erro)
  if (!pg) return null
  const base = { codigo: pg.code, restricao: pg.constraint }

  switch (pg.code) {
    case "23505": // unicidade
    case "23514": // check
    case "23P01": // exclusão
      return {
        ...base,
        ...(MOTIVOS[pg.constraint ?? ""] ?? { mensagem: "O banco recusou a gravação por uma regra do cadastro." }),
      }
    case "23001": // chave estrangeira com `on delete restrict`, como a da sala no bloco (RN08)
    case "23503": {
      // Chave estrangeira. Os dois sentidos têm o mesmo código; o detalhe diz qual foi.
      if (pg.detail?.includes("is not present")) {
        return { ...base, mensagem: "Um registro ligado a este não existe mais. Atualize a tela e tente de novo." }
      }
      const proprio = MOTIVOS_DE_EXCLUSAO[pg.constraint ?? ""]
      if (proprio) return { ...base, ...proprio }
      const tabela = TABELA_DA_CHAVE.get(pg.constraint ?? "")
      const onde = (tabela && USADO_EM[tabela]) ?? "em outros cadastros"
      return { ...base, mensagem: `Não é possível excluir: o registro ainda é usado ${onde}.` }
    }
    case "23502": // campo obrigatório
      return { ...base, mensagem: `Falta preencher um campo obrigatório${pg.column ? ` (${pg.column})` : ""}.` }
    case "P0001":
      // O gatilho de histórico recusa a gravação sem autor. É erro de programação:
      // a gravação não passou pelo comAutor.
      if (pg.message.includes("app.usuario_id")) {
        return { ...base, mensagem: "Gravação sem autor: toda gravação precisa passar pelo comAutor.", regra: "RNF013" }
      }
      return null
    default:
      return null
  }
}

/** Erro com a recusa traduzida, para quem prefere lançar a seguir. */
export class RecusaDoBanco extends Error {
  constructor(
    readonly recusa: Recusa,
    opcoes?: { cause?: unknown },
  ) {
    super(recusa.regra ? `${recusa.mensagem} (${recusa.regra})` : recusa.mensagem, opcoes)
    this.name = "RecusaDoBanco"
  }
}
