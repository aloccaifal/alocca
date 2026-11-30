-- Migração própria (drizzle-kit generate --custom): o que o Drizzle não descreve na faixa_padrao.

-- O padrão começa com as faixas do semestre de trabalho, se houver um.
-- Roda antes dos gatilhos de histórico: a migração não tem app.usuario_id.
insert into faixa_padrao (turno_id, ordem, inicio, fim)
select f.turno_id, f.ordem, f.inicio, f.fim
  from faixa_horario f
  join semestre s on s.id = f.semestre_id
 where s.situacao = 'de_trabalho';
--> statement-breakpoint

-- Histórico (RNF013) e atualizado_em, como nas outras tabelas de negócio.
create trigger historico after insert or update or delete on faixa_padrao
  for each row execute function registrar_historico();
--> statement-breakpoint
create trigger atualizado_em before update on faixa_padrao
  for each row execute function tocar_atualizado_em();
