-- Migração própria (drizzle-kit generate --custom): o que o Drizzle não descreve na aula_docente.

-- Histórico (RNF013), como nas outras tabelas de ligação: a chave é o par aula e docente.
-- A tabela não tem atualizado_em, então fica sem o gatilho dele.
create trigger historico after insert or update or delete on aula_docente
  for each row execute function registrar_historico('aula_id', 'docente_id');
