-- Migração própria (drizzle-kit generate --custom): regras que dependem das tabelas.
-- Prova de conceito: só o gatilho de atualizado_em em usuario. Na fase 2 entram as
-- restrições de exclusão, o histórico, as visões e uso_da_sala (05-banco/03-esquema.sql).

create trigger atualizado_em before update on usuario
  for each row execute function tocar_atualizado_em();
