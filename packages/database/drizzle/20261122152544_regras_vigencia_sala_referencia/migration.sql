-- Migração própria (drizzle-kit generate --custom): o que o Drizzle não descreve na
-- turma_sala_referencia, igual ao 05-banco/03-esquema.sql da modelagem.

-- Duas vigências da sala de referência da mesma turma não se sobrepõem (RN23).
alter table turma_sala_referencia
  add constraint turma_sala_referencia_turma_id_daterange_excl
  exclude using gist (turma_id with =, daterange(vigente_desde, vigente_ate, '[]') with &&);
--> statement-breakpoint

-- A sala de referência que a turma já tem vale desde o início do semestre dela.
-- Roda antes dos gatilhos de histórico: a migração não tem app.usuario_id.
insert into turma_sala_referencia (turma_id, sala_id, vigente_desde)
select t.id, t.sala_referencia_id, s.inicio
  from turma t
  join semestre s on s.id = t.semestre_id
 where t.sala_referencia_id is not null;
--> statement-breakpoint

-- Histórico (RNF013) e atualizado_em, como nas outras tabelas de negócio.
create trigger historico after insert or update or delete on turma_sala_referencia
  for each row execute function registrar_historico();
--> statement-breakpoint
create trigger atualizado_em before update on turma_sala_referencia
  for each row execute function tocar_atualizado_em();
