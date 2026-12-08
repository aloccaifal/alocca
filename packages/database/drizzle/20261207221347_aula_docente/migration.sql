CREATE TABLE "aula_docente" (
	"aula_id" integer,
	"docente_id" integer,
	CONSTRAINT "aula_docente_pkey" PRIMARY KEY("aula_id","docente_id")
);
--> statement-breakpoint
CREATE INDEX "aula_docente_docente_id_idx" ON "aula_docente" ("docente_id");--> statement-breakpoint
ALTER TABLE "aula_docente" ADD CONSTRAINT "aula_docente_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "aula"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "aula_docente" ADD CONSTRAINT "aula_docente_docente_id_fkey" FOREIGN KEY ("docente_id") REFERENCES "docente"("id");