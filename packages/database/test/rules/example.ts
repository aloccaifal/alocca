/**
 * Dados de exemplo e o banco dos testes de regra de negócio (fase 3).
 *
 * São os mesmos dados dos testes do 05-banco da modelagem, tirados do
 * protótipo. Os ids são fixos, porque cada arquivo de teste começa de um banco
 * vazio:
 *
 * | Tabela | Id | O que é |
 * |---|---|---|
 * | usuario | 1 | Paulo Henrique Lima, autor de todas as gravações |
 * | semestre | 1 | 2026.1, de 09/02 a 10/07/2026, de trabalho |
 * | semestre | 2 | 2025.2, de 04/08 a 19/12/2025, encerrado |
 * | faixa_horario | 1, 2, 3 | 1ª, 2ª e 3ª aulas da manhã de 2026.1 |
 * | faixa_horario | 4 | 1ª aula da tarde de 2026.1 |
 * | bloco | 1 | BPRI, Bloco Principal |
 * | sala | 1, 2, 3 | BPRI-1-03, BPRI-1-11 e BPRI-1-24 |
 * | curso | 1 | DS, Desenvolvimento de Sistemas |
 * | turma | 1 | 912C, manhã, 35 alunos estimados, sala de referência BPRI-1-24 |
 * | disciplina_turma | 1, 2 | Física e Educação Física da 912C |
 * | aula | 1 | Física: quarta-feira, 2ª aula da manhã, alocada na BPRI-1-24 (alocacao 1) |
 * | aula | 2 | Educação Física: segunda-feira, 1ª aula da manhã, sem sala |
 *
 * Os turnos (1 Manhã, 2 Tarde, 3 Noite) e a configuração vêm da migração `carga_inicial`.
 */
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest"

import { type Banco, bancoDeTeste, recusaComando } from "../support"

export const DADOS_DE_EXEMPLO = `
  select set_config('app.usuario_id', '1', false);
  insert into usuario (nome, login, email) values ('Paulo Henrique Lima', 'paulo.lima', 'paulo.lima@ifal.edu.br');
  insert into semestre (codigo, inicio, fim, situacao) values
    ('2026.1', '2026-02-09', '2026-07-10', 'de_trabalho'),
    ('2025.2', '2025-08-04', '2025-12-19', 'encerrado');
  insert into faixa_horario (semestre_id, turno_id, ordem, inicio, fim) values
    (1, 1, 1, '07:00', '07:50'), (1, 1, 2, '07:50', '08:40'), (1, 1, 3, '08:40', '09:30'),
    (1, 2, 1, '13:00', '13:50');
  insert into bloco (sigla, nome) values ('BPRI', 'Bloco Principal');
  insert into sala (bloco_id, codigo, andar) values (1, 'BPRI-1-03', 1), (1, 'BPRI-1-11', 1), (1, 'BPRI-1-24', 1);
  insert into curso (sigla, nome, nivel) values ('DS', 'Desenvolvimento de Sistemas', 'tecnico_integrado');
  insert into disciplina (curso_id, nome) values (1, 'Física'), (1, 'Educação Física');
  insert into turma (semestre_id, curso_id, turno_id, nome, origem_cadastro, estimativa_alunos, sala_referencia_id)
    values (1, 1, 1, '912C', 'horario_oficial', 35, 3);
  insert into disciplina_turma (turma_id, disciplina_id) values (1, 1), (1, 2);
  insert into aula (disciplina_turma_id, dia_semana, vigente_desde) values (1, 3, '2026-02-09');
  insert into aula_faixa values (1, 2);
  insert into alocacao (aula_id, sala_id, origem, vigente_desde, confirmada_por)
    values (1, 3, 'sala_referencia', '2026-02-09', 1);
  insert into aula (disciplina_turma_id, dia_semana, vigente_desde) values (2, 1, '2026-02-09');
  insert into aula_faixa values (2, 1);
`

/**
 * Um banco novo com as migrações e os dados de exemplo. O autor das gravações
 * fica sendo o usuário 1, na sessão inteira.
 */
export async function bancoComDadosDeExemplo() {
  const banco = await bancoDeTeste()
  await banco.cliente.exec(DADOS_DE_EXEMPLO)
  return banco
}

/**
 * Prepara o banco do arquivo de teste: um banco novo com as migrações e os
 * dados de exemplo, e uma transação por teste, desfeita no fim. Assim cada
 * teste começa dos mesmos dados e não depende da ordem dos outros.
 *
 * O autor das gravações é o usuário 1. Um teste pode trocar o autor com
 * `set_config`; a troca também é desfeita com a transação.
 *
 * Não serve para testar o que abre a própria transação, como o `comAutor`: o
 * fim dessa transação encerraria a do teste.
 */
export function usarBancoDeExemplo() {
  let banco: Banco

  beforeAll(async () => {
    banco = await bancoComDadosDeExemplo()
  })
  beforeEach(async () => {
    await banco.cliente.exec("begin")
  })
  afterEach(async () => {
    await banco.cliente.exec("rollback")
  })
  afterAll(async () => {
    await banco.cliente.close()
  })

  return {
    /** O banco pelo Drizzle, para testar as consultas do pacote. */
    get orm() {
      return banco.db
    },
    /** Roda um ou mais comandos SQL. */
    exec: async (comando: string) => {
      await banco.cliente.exec(comando)
    },
    /** Linhas de uma consulta. */
    linhas: async <T = Record<string, unknown>>(consulta: string) => (await banco.cliente.query<T>(consulta)).rows,
    /** Primeiro valor da primeira linha de uma consulta, ou `undefined` se não houver linha. */
    valor: async (consulta: string): Promise<unknown> => {
      const { rows } = await banco.cliente.query<Record<string, unknown>>(consulta)
      return rows[0] ? Object.values(rows[0])[0] : undefined
    },
    /** O comando precisa ser recusado pelo motivo indicado (ver `recusa`). */
    recusa: (comando: string, motivo: string) => recusaComando(banco, comando, motivo),
  }
}

/** Inclui uma reserva ativa e as suas faixas. Devolve o id da reserva. */
export async function incluirReserva(
  db: ReturnType<typeof usarBancoDeExemplo>,
  { sala = 1, data = "2026-04-15", faixas = [1, 2], responsavel = "Coordenação de Hotelaria" } = {},
) {
  const id = await db.valor(`
    insert into reserva (semestre_id, sala_id, data, responsavel_nome, responsavel_vinculo, finalidade, participantes_previstos)
    values (1, ${sala}, '${data}', '${responsavel}', 'coordenação de curso', 'evento', 40) returning id`)
  for (const faixa of faixas) {
    await db.exec(`insert into reserva_faixa (reserva_id, faixa_horario_id, sala_id, data, situacao)
                   values (${id}, ${faixa}, ${sala}, '${data}', 'ativa')`)
  }
  return id as number
}
