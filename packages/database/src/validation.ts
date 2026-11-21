/**
 * Validação das gravações (plano do banco, fase 4), em `@aloca/database/validation`.
 *
 * Os esquemas Zod saem do próprio schema do Drizzle (`drizzle-orm/zod`): os
 * campos, os tipos, o que é obrigatório e os valores de cada enum vêm de lá, e
 * não há uma segunda lista de campos para manter. Por cima vão as regras de
 * cada campo que o banco também confere, com mensagem em português.
 *
 * - **Sem `server-only`:** os formulários das telas podem usar os mesmos
 *   esquemas. Este módulo não abre conexão.
 * - **Esquemas da tabela inteira:** cada formulário escolhe os seus campos com
 *   `.pick()`.
 * - **Regras entre campos** (o fim depois do início, as colunas de cada tipo
 *   de eventualidade) ficam no banco e voltam pela tradução das recusas
 *   (`errors.ts`). Um `.refine` aqui impediria o `.pick()` e o `.partial()`.
 */
import { createInsertSchema, createUpdateSchema } from "drizzle-orm/zod"
import { z } from "zod"

import {
  bloco,
  configuracao,
  curso,
  destinacao,
  diaSemAula,
  disciplina,
  disciplinaForaDaSala,
  disciplinaTurma,
  docente,
  eventualidade,
  faixaHorario,
  indisponibilidadeSala,
  itemVistoria,
  itemVistoriado,
  papel,
  permissao,
  reserva,
  reservaRecorrente,
  sala,
  semestre,
  turma,
  usoFixo,
  usuario,
  vistoria,
} from "./schema"

// Mensagens padrão do Zod em português. O sistema é todo em português.
// O `createSchemaFactory({ zodInstance })` perderia os tipos dos enums; as
// funções importadas direto usam a mesma instância do Zod e mantêm os tipos.
z.config(z.locales.ptBR())

// ---------------------------------------------------------------------------
// Regras de campo reaproveitadas
// ---------------------------------------------------------------------------

const preenchido = (oQue: string) => (s: z.ZodString) => s.trim().min(1, `Informe ${oQue}.`)
const maiusculas = (oQue: string) => (s: z.ZodString) => s.trim().toUpperCase().min(1, `Informe ${oQue}.`)
const data = (s: z.ZodString) => s.regex(/^\d{4}-\d{2}-\d{2}$/, "Use uma data no formato aaaa-mm-dd.")
const hora = (s: z.ZodString) => s.regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Use uma hora no formato hh:mm.")
const naoNegativo = (oQue: string) => (s: z.ZodNumber) => s.min(0, `${oQue} não pode ser negativo.`)
const maiorQueZero = (oQue: string) => (s: z.ZodNumber) => s.min(1, `${oQue} precisa ser maior que zero.`)
const diaDaSemana = (s: z.ZodNumber) => s.min(1, "O dia da semana vai de segunda (1) a sábado (6).").max(6, "O dia da semana vai de segunda (1) a sábado (6).")

// ---------------------------------------------------------------------------
// Regras de cada tabela
// ---------------------------------------------------------------------------

const regras = {
  semestre: {
    codigo: (s: z.ZodString) => s.trim().regex(/^\d{4}\.[12]$/, "Use o formato ano.número, como 2026.1."),
    inicio: data,
    fim: data,
  },
  diaSemAula: { data, motivo: preenchido("o motivo") },
  faixaHorario: {
    ordem: (s: z.ZodNumber) => s.min(1, "A faixa de horário vai da 1ª à 8ª.").max(8, "A faixa de horário vai da 1ª à 8ª."),
    inicio: hora,
    fim: hora,
  },
  curso: { sigla: preenchido("a sigla"), nome: preenchido("o nome") },
  disciplina: { nome: preenchido("o nome") },
  disciplinaForaDaSala: { nome: preenchido("o nome") },
  docente: { nome: preenchido("o nome") },
  turma: {
    nome: preenchido("o nome"),
    vagasOfertadas: naoNegativo("O número de vagas ofertadas"),
    aprovadosTurmaOrigem: naoNegativo("O número de aprovados da turma de origem"),
    repetentesNoAno: naoNegativo("O número de repetentes no ano"),
    estimativaAlunos: naoNegativo("A estimativa de alunos"),
  },
  disciplinaTurma: { quantidadeAlunos: maiorQueZero("A quantidade de alunos da disciplina") },
  bloco: { sigla: maiusculas("a sigla"), nome: preenchido("o nome") },
  sala: { codigo: maiusculas("o código da sala"), nomeNoHorario: (s: z.ZodString) => s.trim() },
  indisponibilidadeSala: { de: data, ate: data, motivo: preenchido("o motivo") },
  itemVistoria: { nome: preenchido("o nome"), ordem: naoNegativo("A ordem") },
  vistoria: {
    data,
    cadeirasPresentes: naoNegativo("O número de cadeiras presentes"),
    cadeirasComProblema: naoNegativo("O número de cadeiras com problema"),
    cadeirasNaoVerificadas: naoNegativo("O número de cadeiras não verificadas"),
  },
  itemVistoriado: {
    totalPresente: naoNegativo("O total presente"),
    comProblema: naoNegativo("A quantidade com problema"),
    naoVerificados: naoNegativo("A quantidade não verificada"),
  },
  usoFixo: { atividade: preenchido("a atividade") },
  configuracao: {
    limiteSobraCadeiras: (s: z.ZodNumber) =>
      s.min(0.1, "O percentual da sobra de cadeiras vai de 10% a 90%.").max(0.9, "O percentual da sobra de cadeiras vai de 10% a 90%."),
  },
  reservaRecorrente: { diaSemana: diaDaSemana, de: data, ate: data },
  reserva: {
    data,
    responsavelNome: preenchido("o responsável"),
    responsavelVinculo: preenchido("o vínculo do responsável"),
    responsavelContato: (s: z.ZodString) => s.trim(),
    participantesPrevistos: maiorQueZero("O número de participantes previstos"),
    motivoCancelamento: (s: z.ZodString) => s.trim().min(1, "Informe o motivo do cancelamento."),
  },
  eventualidade: { data, dataDestino: data, motivo: preenchido("o motivo") },
  papel: { nome: preenchido("o nome") },
  usuario: {
    nome: preenchido("o nome"),
    login: preenchido("o login"),
    email: (s: z.ZodString) => s.trim().pipe(z.email("Informe um e-mail válido.")),
    ramal: (s: z.ZodString) => s.trim(),
  },
} as const

// ---------------------------------------------------------------------------
// Esquemas de inclusão e de alteração, por tabela
// ---------------------------------------------------------------------------

/**
 * Esquemas de cada tabela que recebe dados de formulário. As tabelas que só o
 * sistema grava ficam de fora: o histórico, as tabelas do Better Auth, as
 * cópias das chaves compostas (faixas da reserva e ocorrências da
 * eventualidade) e o que vem da importação do horário e da alocação.
 */
export const validacao = {
  semestre: {
    inclusao: createInsertSchema(semestre, regras.semestre),
    alteracao: createUpdateSchema(semestre, regras.semestre),
  },
  diaSemAula: {
    inclusao: createInsertSchema(diaSemAula, regras.diaSemAula),
    alteracao: createUpdateSchema(diaSemAula, regras.diaSemAula),
  },
  faixaHorario: {
    inclusao: createInsertSchema(faixaHorario, regras.faixaHorario),
    alteracao: createUpdateSchema(faixaHorario, regras.faixaHorario),
  },
  curso: {
    inclusao: createInsertSchema(curso, regras.curso),
    alteracao: createUpdateSchema(curso, regras.curso),
  },
  disciplina: {
    inclusao: createInsertSchema(disciplina, regras.disciplina),
    alteracao: createUpdateSchema(disciplina, regras.disciplina),
  },
  disciplinaForaDaSala: {
    inclusao: createInsertSchema(disciplinaForaDaSala, regras.disciplinaForaDaSala),
    alteracao: createUpdateSchema(disciplinaForaDaSala, regras.disciplinaForaDaSala),
  },
  docente: {
    inclusao: createInsertSchema(docente, regras.docente),
    alteracao: createUpdateSchema(docente, regras.docente),
  },
  turma: {
    inclusao: createInsertSchema(turma, regras.turma),
    alteracao: createUpdateSchema(turma, regras.turma),
  },
  disciplinaTurma: {
    inclusao: createInsertSchema(disciplinaTurma, regras.disciplinaTurma),
    alteracao: createUpdateSchema(disciplinaTurma, regras.disciplinaTurma),
  },
  bloco: {
    inclusao: createInsertSchema(bloco, regras.bloco),
    alteracao: createUpdateSchema(bloco, regras.bloco),
  },
  sala: {
    inclusao: createInsertSchema(sala, regras.sala),
    alteracao: createUpdateSchema(sala, regras.sala),
  },
  indisponibilidadeSala: {
    inclusao: createInsertSchema(indisponibilidadeSala, regras.indisponibilidadeSala),
    alteracao: createUpdateSchema(indisponibilidadeSala, regras.indisponibilidadeSala),
  },
  itemVistoria: {
    inclusao: createInsertSchema(itemVistoria, regras.itemVistoria),
    alteracao: createUpdateSchema(itemVistoria, regras.itemVistoria),
  },
  vistoria: {
    inclusao: createInsertSchema(vistoria, regras.vistoria),
    alteracao: createUpdateSchema(vistoria, regras.vistoria),
  },
  itemVistoriado: {
    inclusao: createInsertSchema(itemVistoriado, regras.itemVistoriado),
    alteracao: createUpdateSchema(itemVistoriado, regras.itemVistoriado),
  },
  usoFixo: {
    inclusao: createInsertSchema(usoFixo, regras.usoFixo),
    alteracao: createUpdateSchema(usoFixo, regras.usoFixo),
  },
  destinacao: {
    inclusao: createInsertSchema(destinacao),
    alteracao: createUpdateSchema(destinacao),
  },
  configuracao: {
    alteracao: createUpdateSchema(configuracao, regras.configuracao),
  },
  reservaRecorrente: {
    inclusao: createInsertSchema(reservaRecorrente, regras.reservaRecorrente),
    alteracao: createUpdateSchema(reservaRecorrente, regras.reservaRecorrente),
  },
  reserva: {
    inclusao: createInsertSchema(reserva, regras.reserva),
    alteracao: createUpdateSchema(reserva, regras.reserva),
  },
  eventualidade: {
    inclusao: createInsertSchema(eventualidade, regras.eventualidade),
    alteracao: createUpdateSchema(eventualidade, regras.eventualidade),
  },
  papel: {
    inclusao: createInsertSchema(papel, regras.papel),
    alteracao: createUpdateSchema(papel, regras.papel),
  },
  permissao: {
    inclusao: createInsertSchema(permissao),
    alteracao: createUpdateSchema(permissao),
  },
  usuario: {
    inclusao: createInsertSchema(usuario, regras.usuario),
    alteracao: createUpdateSchema(usuario, regras.usuario),
  },
}

export { z }

// Regras da conta que os formulários mostram (login e senha), sem código de servidor.
export { REGRAS_DO_LOGIN, TAMANHO_MAXIMO_DA_SENHA, TAMANHO_MINIMO_DA_SENHA } from "./access-rules"
