ALTER TABLE "turma" RENAME COLUMN "retidos_no_ano" TO "repetentes_no_ano";--> statement-breakpoint
ALTER TABLE "turma" RENAME CONSTRAINT "turma_retidos_no_ano_check" TO "turma_repetentes_no_ano_check";--> statement-breakpoint
ALTER TABLE "turma" DROP CONSTRAINT "turma_repetentes_no_ano_check", ADD CONSTRAINT "turma_repetentes_no_ano_check" CHECK ("repetentes_no_ano" >= 0);