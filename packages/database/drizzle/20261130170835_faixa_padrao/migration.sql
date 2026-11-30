CREATE TABLE "faixa_padrao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "faixa_padrao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"turno_id" smallint NOT NULL,
	"ordem" smallint NOT NULL,
	"inicio" time NOT NULL,
	"fim" time NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faixa_padrao_turno_id_ordem_key" UNIQUE("turno_id","ordem"),
	CONSTRAINT "faixa_padrao_ordem_check" CHECK ("ordem" between 1 and 8),
	CONSTRAINT "faixa_padrao_check" CHECK ("fim" > "inicio")
);
--> statement-breakpoint
ALTER TABLE "faixa_padrao" ADD CONSTRAINT "faixa_padrao_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");