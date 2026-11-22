CREATE TABLE "turma_sala_referencia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "turma_sala_referencia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"turma_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_ate" date,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turma_sala_referencia_check" CHECK ("vigente_ate" is null or "vigente_ate" >= "vigente_desde")
);
--> statement-breakpoint
CREATE INDEX "turma_sala_referencia_sala_id_idx" ON "turma_sala_referencia" ("sala_id");--> statement-breakpoint
ALTER TABLE "turma_sala_referencia" ADD CONSTRAINT "turma_sala_referencia_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turma"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "turma_sala_referencia" ADD CONSTRAINT "turma_sala_referencia_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");