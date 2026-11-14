-- Migração própria (drizzle-kit generate --custom): dados sem os quais o sistema não funciona,
-- iguais à carga inicial do 05-banco/03-esquema.sql. Valem em qualquer ambiente, inclusive na
-- implantação. Os dados de demonstração ficam na semente (fase 6), não aqui.
-- turno e configuracao ficam fora do histórico, então não precisam de app.usuario_id.

insert into turno (id, nome, ordem) values (1, 'Manhã', 1), (2, 'Tarde', 2), (3, 'Noite', 3);
--> statement-breakpoint
insert into configuracao default values;
