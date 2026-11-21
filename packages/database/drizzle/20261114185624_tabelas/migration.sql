CREATE TYPE "acao_historico" AS ENUM('inclusao', 'alteracao', 'exclusao');--> statement-breakpoint
CREATE TYPE "area_sistema" AS ENUM('semestres', 'cadastros', 'vistoria', 'horario_oficial', 'alocacao', 'disponibilidade_e_reservas', 'mapa_de_salas', 'administracao');--> statement-breakpoint
CREATE TYPE "curso_situacao" AS ENUM('ativo', 'inativo');--> statement-breakpoint
CREATE TYPE "eventualidade_situacao" AS ENUM('ativa', 'desfeita');--> statement-breakpoint
CREATE TYPE "eventualidade_tipo" AS ENUM('turma_fora', 'aula_nao_ocorre', 'troca_na_data', 'remanejamento');--> statement-breakpoint
CREATE TYPE "finalidade" AS ENUM('aula_extra', 'reposicao', 'evento', 'outra');--> statement-breakpoint
CREATE TYPE "formato_importacao" AS ENUM('pdf', 'planilha');--> statement-breakpoint
CREATE TYPE "nivel_ensino" AS ENUM('tecnico_integrado', 'subsequente', 'proeja', 'superior');--> statement-breakpoint
CREATE TYPE "nivel_permissao" AS ENUM('sem_acesso', 'consultar', 'consultar_e_alterar');--> statement-breakpoint
CREATE TYPE "origem_sala" AS ENUM('sala_referencia', 'ajuste_disciplina', 'horario_oficial', 'encaixe');--> statement-breakpoint
CREATE TYPE "reserva_situacao" AS ENUM('ativa', 'cancelada');--> statement-breakpoint
CREATE TYPE "sala_situacao" AS ENUM('ativa', 'desativada');--> statement-breakpoint
CREATE TYPE "sala_tipo" AS ENUM('convencional', 'laboratorio');--> statement-breakpoint
CREATE TYPE "semestre_situacao" AS ENUM('em_preparacao', 'de_trabalho', 'encerrado');--> statement-breakpoint
CREATE TYPE "serie_tipo" AS ENUM('toda_semana', 'datas_avulsas');--> statement-breakpoint
CREATE TYPE "turma_origem_cadastro" AS ENUM('horario_oficial', 'manual');--> statement-breakpoint
CREATE TYPE "vistoria_situacao" AS ENUM('rascunho', 'concluida');--> statement-breakpoint
CREATE TABLE "ano_letivo_tecnico" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ano_letivo_tecnico_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"primeiro_semestre_id" integer NOT NULL UNIQUE,
	"segundo_semestre_id" integer NOT NULL UNIQUE,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ano_letivo_tecnico_check" CHECK ("primeiro_semestre_id" <> "segundo_semestre_id")
);
--> statement-breakpoint
CREATE TABLE "dia_sem_aula" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "dia_sem_aula_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"data" date NOT NULL,
	"motivo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dia_sem_aula_semestre_id_data_key" UNIQUE("semestre_id","data")
);
--> statement-breakpoint
CREATE TABLE "faixa_horario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "faixa_horario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"turno_id" smallint NOT NULL,
	"ordem" smallint NOT NULL,
	"inicio" time NOT NULL,
	"fim" time NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faixa_horario_semestre_id_turno_id_ordem_key" UNIQUE("semestre_id","turno_id","ordem"),
	CONSTRAINT "faixa_horario_ordem_check" CHECK ("ordem" between 1 and 8),
	CONSTRAINT "faixa_horario_check" CHECK ("fim" > "inicio")
);
--> statement-breakpoint
CREATE TABLE "semestre" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "semestre_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codigo" text NOT NULL UNIQUE,
	"inicio" date NOT NULL,
	"fim" date NOT NULL,
	"situacao" "semestre_situacao" DEFAULT 'em_preparacao'::"semestre_situacao" NOT NULL,
	"heranca_aplicada_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "semestre_codigo_check" CHECK ("codigo" ~ '^[0-9]{4}\.[12]$'),
	CONSTRAINT "semestre_check" CHECK ("fim" > "inicio")
);
--> statement-breakpoint
CREATE TABLE "turno" (
	"id" smallint PRIMARY KEY,
	"nome" text NOT NULL UNIQUE,
	"ordem" smallint NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "aula" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "aula_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"disciplina_turma_id" integer NOT NULL,
	"dia_semana" smallint NOT NULL,
	"laboratorio_no_horario" text,
	"versao_horario_id" integer,
	"vigente_desde" date NOT NULL,
	"vigente_ate" date,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aula_dia_semana_check" CHECK ("dia_semana" between 1 and 6),
	CONSTRAINT "aula_check" CHECK ("vigente_ate" is null or "vigente_ate" >= "vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "aula_faixa" (
	"aula_id" integer,
	"faixa_horario_id" integer,
	CONSTRAINT "aula_faixa_pkey" PRIMARY KEY("aula_id","faixa_horario_id")
);
--> statement-breakpoint
CREATE TABLE "curso" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "curso_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sigla" text NOT NULL UNIQUE,
	"nome" text NOT NULL,
	"nivel" "nivel_ensino" NOT NULL,
	"situacao" "curso_situacao" DEFAULT 'ativo'::"curso_situacao" NOT NULL,
	"bloco_referencia_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disciplina" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "disciplina_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"curso_id" integer NOT NULL,
	"nome" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disciplina_fora_da_sala" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "disciplina_fora_da_sala_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disciplina_turma" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "disciplina_turma_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"turma_id" integer NOT NULL,
	"disciplina_id" integer NOT NULL,
	"quantidade_alunos" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disciplina_turma_turma_id_disciplina_id_key" UNIQUE("turma_id","disciplina_id"),
	CONSTRAINT "disciplina_turma_quantidade_alunos_check" CHECK ("quantidade_alunos" > 0)
);
--> statement-breakpoint
CREATE TABLE "disciplina_turma_docente" (
	"disciplina_turma_id" integer,
	"docente_id" integer,
	CONSTRAINT "disciplina_turma_docente_pkey" PRIMARY KEY("disciplina_turma_id","docente_id")
);
--> statement-breakpoint
CREATE TABLE "docente" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "docente_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turma" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "turma_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"curso_id" integer NOT NULL,
	"turno_id" smallint NOT NULL,
	"nome" text NOT NULL,
	"origem_cadastro" "turma_origem_cadastro" NOT NULL,
	"de_ingresso" boolean DEFAULT false NOT NULL,
	"reoferta" boolean DEFAULT false NOT NULL,
	"vagas_ofertadas" integer,
	"turma_origem_id" integer,
	"aprovados_turma_origem" integer,
	"retidos_no_ano" integer,
	"estimativa_alunos" integer,
	"sala_referencia_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turma_vagas_ofertadas_check" CHECK ("vagas_ofertadas" >= 0),
	CONSTRAINT "turma_aprovados_turma_origem_check" CHECK ("aprovados_turma_origem" >= 0),
	CONSTRAINT "turma_retidos_no_ano_check" CHECK ("retidos_no_ano" >= 0),
	CONSTRAINT "turma_estimativa_alunos_check" CHECK ("estimativa_alunos" >= 0),
	CONSTRAINT "turma_check" CHECK ("turma_origem_id" <> "id")
);
--> statement-breakpoint
CREATE TABLE "versao_horario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "versao_horario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"numero" integer NOT NULL,
	"arquivo" text NOT NULL,
	"formato" "formato_importacao" NOT NULL,
	"importada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"importada_por" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "versao_horario_semestre_id_numero_key" UNIQUE("semestre_id","numero"),
	CONSTRAINT "versao_horario_numero_check" CHECK ("numero" > 0)
);
--> statement-breakpoint
CREATE TABLE "bloco" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bloco_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sigla" text NOT NULL UNIQUE,
	"nome" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bloco_sigla_check" CHECK ("sigla" = upper("sigla"))
);
--> statement-breakpoint
CREATE TABLE "indisponibilidade_sala" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "indisponibilidade_sala_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sala_id" integer NOT NULL,
	"de" date NOT NULL,
	"ate" date NOT NULL,
	"motivo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "indisponibilidade_sala_check" CHECK ("ate" >= "de")
);
--> statement-breakpoint
CREATE TABLE "item_vistoria" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "item_vistoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"no_formulario" boolean DEFAULT true NOT NULL,
	"ordem" smallint NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_vistoriado" (
	"vistoria_id" integer,
	"item_vistoria_id" integer,
	"total_presente" integer DEFAULT 0 NOT NULL,
	"com_problema" integer DEFAULT 0 NOT NULL,
	"nao_verificados" integer DEFAULT 0 NOT NULL,
	"em_condicoes" integer GENERATED ALWAYS AS (total_presente - com_problema - nao_verificados) STORED,
	"problema" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_vistoriado_pkey" PRIMARY KEY("vistoria_id","item_vistoria_id"),
	CONSTRAINT "item_vistoriado_total_presente_check" CHECK ("total_presente" >= 0),
	CONSTRAINT "item_vistoriado_com_problema_check" CHECK ("com_problema" >= 0),
	CONSTRAINT "item_vistoriado_nao_verificados_check" CHECK ("nao_verificados" >= 0),
	CONSTRAINT "item_vistoriado_check" CHECK ("com_problema" + "nao_verificados" <= "total_presente")
);
--> statement-breakpoint
CREATE TABLE "sala" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sala_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"bloco_id" integer NOT NULL,
	"codigo" text NOT NULL UNIQUE,
	"andar" smallint NOT NULL,
	"tipo" "sala_tipo" DEFAULT 'convencional'::"sala_tipo" NOT NULL,
	"nome_no_horario" text UNIQUE,
	"situacao" "sala_situacao" DEFAULT 'ativa'::"sala_situacao" NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sala_codigo_check" CHECK ("codigo" = upper("codigo"))
);
--> statement-breakpoint
CREATE TABLE "vistoria" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "vistoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sala_id" integer NOT NULL,
	"semestre_id" integer NOT NULL,
	"situacao" "vistoria_situacao" DEFAULT 'rascunho'::"vistoria_situacao" NOT NULL,
	"data" date,
	"cadeiras_presentes" integer,
	"cadeiras_com_problema" integer DEFAULT 0 NOT NULL,
	"cadeiras_nao_verificadas" integer DEFAULT 0 NOT NULL,
	"cadeiras_em_condicoes" integer GENERATED ALWAYS AS (cadeiras_presentes - cadeiras_com_problema - cadeiras_nao_verificadas) STORED,
	"observacoes" text,
	"concluida_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vistoria_sala_id_semestre_id_key" UNIQUE("sala_id","semestre_id"),
	CONSTRAINT "vistoria_cadeiras_presentes_check" CHECK ("cadeiras_presentes" >= 0),
	CONSTRAINT "vistoria_cadeiras_com_problema_check" CHECK ("cadeiras_com_problema" >= 0),
	CONSTRAINT "vistoria_cadeiras_nao_verificadas_check" CHECK ("cadeiras_nao_verificadas" >= 0),
	CONSTRAINT "vistoria_check" CHECK ("cadeiras_com_problema" + "cadeiras_nao_verificadas" <= "cadeiras_presentes"),
	CONSTRAINT "vistoria_check1" CHECK (("situacao" = 'concluida') = ("concluida_em" is not null)),
	CONSTRAINT "vistoria_check2" CHECK ("situacao" = 'rascunho' or ("cadeiras_presentes" is not null and "cadeiras_nao_verificadas" = 0))
);
--> statement-breakpoint
CREATE TABLE "alocacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "alocacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"aula_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	"origem" "origem_sala" NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_ate" date,
	"confirmada_por" integer NOT NULL,
	"confirmada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alocacao_check" CHECK ("vigente_ate" is null or "vigente_ate" >= "vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "configuracao" (
	"id" boolean PRIMARY KEY DEFAULT true,
	"limite_sobra_cadeiras" numeric(3,2) DEFAULT 0.50 NOT NULL,
	CONSTRAINT "configuracao_id_check" CHECK ("id"),
	CONSTRAINT "configuracao_limite_sobra_cadeiras_check" CHECK ("limite_sobra_cadeiras" between 0.10 and 0.90)
);
--> statement-breakpoint
CREATE TABLE "destinacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "destinacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	"turno_id" smallint NOT NULL,
	"curso_id" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "destinacao_semestre_id_sala_id_turno_id_key" UNIQUE("semestre_id","sala_id","turno_id")
);
--> statement-breakpoint
CREATE TABLE "uso_fixo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "uso_fixo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	"turno_id" smallint NOT NULL,
	"atividade" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uso_fixo_semestre_id_sala_id_turno_id_key" UNIQUE("semestre_id","sala_id","turno_id")
);
--> statement-breakpoint
CREATE TABLE "reserva" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reserva_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"sala_id" integer NOT NULL,
	"data" date NOT NULL,
	"responsavel_nome" text NOT NULL,
	"responsavel_vinculo" text NOT NULL,
	"responsavel_contato" text,
	"finalidade" "finalidade" NOT NULL,
	"participantes_previstos" integer NOT NULL,
	"acima_capacidade_confirmada" boolean DEFAULT false NOT NULL,
	"autorizacao_arquivo" text,
	"reserva_recorrente_id" integer,
	"situacao" "reserva_situacao" DEFAULT 'ativa'::"reserva_situacao" NOT NULL,
	"motivo_cancelamento" text,
	"cancelada_em" timestamp with time zone,
	"cancelada_por" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reserva_id_sala_id_data_situacao_key" UNIQUE("id","sala_id","data","situacao"),
	CONSTRAINT "reserva_participantes_previstos_check" CHECK ("participantes_previstos" > 0),
	CONSTRAINT "reserva_check" CHECK (("situacao" = 'cancelada') = ("motivo_cancelamento" is not null and "cancelada_em" is not null and "cancelada_por" is not null))
);
--> statement-breakpoint
CREATE TABLE "reserva_faixa" (
	"reserva_id" integer,
	"faixa_horario_id" integer,
	"sala_id" integer NOT NULL,
	"data" date NOT NULL,
	"situacao" "reserva_situacao" NOT NULL,
	CONSTRAINT "reserva_faixa_pkey" PRIMARY KEY("reserva_id","faixa_horario_id")
);
--> statement-breakpoint
CREATE TABLE "reserva_recorrente" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reserva_recorrente_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo" "serie_tipo" NOT NULL,
	"dia_semana" smallint,
	"de" date,
	"ate" date,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reserva_recorrente_dia_semana_check" CHECK ("dia_semana" between 1 and 6),
	CONSTRAINT "reserva_recorrente_check" CHECK (("tipo" = 'toda_semana') = ("dia_semana" is not null and "de" is not null and "ate" is not null)),
	CONSTRAINT "reserva_recorrente_check1" CHECK ("ate" >= "de")
);
--> statement-breakpoint
CREATE TABLE "eventualidade" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "eventualidade_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"tipo" "eventualidade_tipo" NOT NULL,
	"situacao" "eventualidade_situacao" DEFAULT 'ativa'::"eventualidade_situacao" NOT NULL,
	"motivo" text NOT NULL,
	"data" date NOT NULL,
	"disciplina_turma_id" integer,
	"turma_id" integer,
	"turno_id" smallint,
	"sala_destino_id" integer,
	"data_destino" date,
	"registrada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"registrada_por" integer NOT NULL,
	"desfeita_em" timestamp with time zone,
	"desfeita_por" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "eventualidade_id_disciplina_turma_id_data_situacao_key" UNIQUE("id","disciplina_turma_id","data","situacao"),
	CONSTRAINT "eventualidade_check" CHECK (("situacao" = 'desfeita') = ("desfeita_em" is not null and "desfeita_por" is not null)),
	CONSTRAINT "eventualidade_check1" CHECK (case "tipo"
    when 'turma_fora'      then "turma_id" is not null and "turno_id" is not null and "disciplina_turma_id" is null
                                and "sala_destino_id" is null and "data_destino" is null
    when 'aula_nao_ocorre' then "disciplina_turma_id" is not null and "turma_id" is null and "turno_id" is null
                                and "sala_destino_id" is null and "data_destino" is null
    when 'troca_na_data'   then "disciplina_turma_id" is not null and "turma_id" is null and "turno_id" is null
                                and "sala_destino_id" is not null and "data_destino" is null
    when 'remanejamento'   then "disciplina_turma_id" is not null and "turma_id" is null and "turno_id" is null
                                and "sala_destino_id" is not null and "data_destino" is not null
  end)
);
--> statement-breakpoint
CREATE TABLE "eventualidade_faixa_destino" (
	"eventualidade_id" integer,
	"faixa_horario_id" integer,
	CONSTRAINT "eventualidade_faixa_destino_pkey" PRIMARY KEY("eventualidade_id","faixa_horario_id")
);
--> statement-breakpoint
CREATE TABLE "eventualidade_ocorrencia" (
	"eventualidade_id" integer,
	"faixa_horario_id" integer,
	"disciplina_turma_id" integer NOT NULL,
	"data" date NOT NULL,
	"situacao" "eventualidade_situacao" NOT NULL,
	CONSTRAINT "eventualidade_ocorrencia_pkey" PRIMARY KEY("eventualidade_id","faixa_horario_id")
);
--> statement-breakpoint
CREATE TABLE "conta" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"conta_id" text NOT NULL,
	"provedor_id" text NOT NULL,
	"senha" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "papel" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "papel_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL UNIQUE,
	"descricao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permissao" (
	"papel_id" integer,
	"area" "area_sistema",
	"nivel" "nivel_permissao" DEFAULT 'sem_acesso'::"nivel_permissao" NOT NULL,
	CONSTRAINT "permissao_pkey" PRIMARY KEY("papel_id","area")
);
--> statement-breakpoint
CREATE TABLE "registro_historico" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "registro_historico_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" integer NOT NULL,
	"entidade" text NOT NULL,
	"registro_id" text NOT NULL,
	"acao" "acao_historico" NOT NULL,
	"antes" jsonb,
	"depois" jsonb,
	"detalhe" text
);
--> statement-breakpoint
CREATE TABLE "sessao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sessao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"token" text NOT NULL UNIQUE,
	"expira_em" timestamp with time zone NOT NULL,
	"ip" text,
	"agente" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"login" text NOT NULL,
	"login_exibicao" text,
	"email" text NOT NULL,
	"email_verificado" boolean DEFAULT false NOT NULL,
	"ramal" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuario_papel" (
	"usuario_id" integer,
	"papel_id" integer,
	CONSTRAINT "usuario_papel_pkey" PRIMARY KEY("usuario_id","papel_id")
);
--> statement-breakpoint
CREATE TABLE "verificacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "verificacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"identificador" text NOT NULL,
	"valor" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versao_mapa" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "versao_mapa_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"semestre_id" integer NOT NULL,
	"numero" integer NOT NULL,
	"divulgada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"divulgada_por" integer NOT NULL,
	"observacao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "versao_mapa_semestre_id_numero_key" UNIQUE("semestre_id","numero"),
	CONSTRAINT "versao_mapa_numero_check" CHECK ("numero" > 0)
);
--> statement-breakpoint
CREATE TABLE "versao_mapa_item" (
	"versao_mapa_id" integer,
	"sala_id" integer,
	"turno_id" smallint,
	"conteudo" text NOT NULL,
	CONSTRAINT "versao_mapa_item_pkey" PRIMARY KEY("versao_mapa_id","sala_id","turno_id")
);
--> statement-breakpoint
CREATE INDEX "faixa_horario_turno_id_idx" ON "faixa_horario" ("turno_id");--> statement-breakpoint
CREATE UNIQUE INDEX "semestre_um_de_trabalho" ON "semestre" ((true)) WHERE "situacao" = 'de_trabalho';--> statement-breakpoint
CREATE INDEX "aula_disciplina_turma_id_dia_semana_idx" ON "aula" ("disciplina_turma_id","dia_semana");--> statement-breakpoint
CREATE INDEX "aula_versao_horario_id_idx" ON "aula" ("versao_horario_id");--> statement-breakpoint
CREATE INDEX "aula_faixa_faixa_horario_id_idx" ON "aula_faixa" ("faixa_horario_id");--> statement-breakpoint
CREATE INDEX "curso_bloco_referencia_id_idx" ON "curso" ("bloco_referencia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "disciplina_nome_no_curso" ON "disciplina" ("curso_id",chave_texto("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "disciplina_fora_nome" ON "disciplina_fora_da_sala" (chave_texto("nome"));--> statement-breakpoint
CREATE INDEX "disciplina_turma_disciplina_id_idx" ON "disciplina_turma" ("disciplina_id");--> statement-breakpoint
CREATE INDEX "disciplina_turma_docente_docente_id_idx" ON "disciplina_turma_docente" ("docente_id");--> statement-breakpoint
CREATE UNIQUE INDEX "docente_nome" ON "docente" (chave_texto("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "turma_nome_no_semestre" ON "turma" ("semestre_id",lower("nome"));--> statement-breakpoint
CREATE INDEX "turma_curso_id_idx" ON "turma" ("curso_id");--> statement-breakpoint
CREATE INDEX "turma_turno_id_idx" ON "turma" ("turno_id");--> statement-breakpoint
CREATE INDEX "turma_turma_origem_id_idx" ON "turma" ("turma_origem_id");--> statement-breakpoint
CREATE INDEX "turma_sala_referencia_id_idx" ON "turma" ("sala_referencia_id");--> statement-breakpoint
CREATE INDEX "versao_horario_importada_por_idx" ON "versao_horario" ("importada_por");--> statement-breakpoint
CREATE UNIQUE INDEX "item_vistoria_nome" ON "item_vistoria" (lower("nome"));--> statement-breakpoint
CREATE INDEX "item_vistoriado_item_vistoria_id_idx" ON "item_vistoriado" ("item_vistoria_id");--> statement-breakpoint
CREATE INDEX "sala_bloco_id_idx" ON "sala" ("bloco_id");--> statement-breakpoint
CREATE INDEX "vistoria_semestre_id_idx" ON "vistoria" ("semestre_id");--> statement-breakpoint
CREATE INDEX "alocacao_sala_id_vigente_desde_idx" ON "alocacao" ("sala_id","vigente_desde");--> statement-breakpoint
CREATE INDEX "alocacao_confirmada_por_idx" ON "alocacao" ("confirmada_por");--> statement-breakpoint
CREATE INDEX "destinacao_sala_id_idx" ON "destinacao" ("sala_id");--> statement-breakpoint
CREATE INDEX "destinacao_turno_id_idx" ON "destinacao" ("turno_id");--> statement-breakpoint
CREATE INDEX "destinacao_curso_id_idx" ON "destinacao" ("curso_id");--> statement-breakpoint
CREATE INDEX "uso_fixo_sala_id_idx" ON "uso_fixo" ("sala_id");--> statement-breakpoint
CREATE INDEX "uso_fixo_turno_id_idx" ON "uso_fixo" ("turno_id");--> statement-breakpoint
CREATE INDEX "reserva_semestre_id_idx" ON "reserva" ("semestre_id");--> statement-breakpoint
CREATE INDEX "reserva_sala_id_data_idx" ON "reserva" ("sala_id","data") WHERE "situacao" = 'ativa';--> statement-breakpoint
CREATE INDEX "reserva_reserva_recorrente_id_idx" ON "reserva" ("reserva_recorrente_id");--> statement-breakpoint
CREATE INDEX "reserva_cancelada_por_idx" ON "reserva" ("cancelada_por");--> statement-breakpoint
CREATE UNIQUE INDEX "reserva_faixa_um_uso" ON "reserva_faixa" ("sala_id","data","faixa_horario_id") WHERE "situacao" = 'ativa';--> statement-breakpoint
CREATE INDEX "reserva_faixa_faixa_horario_id_idx" ON "reserva_faixa" ("faixa_horario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "turma_fora_uma_ativa" ON "eventualidade" ("turma_id","data","turno_id") WHERE "tipo" = 'turma_fora' and "situacao" = 'ativa';--> statement-breakpoint
CREATE INDEX "eventualidade_semestre_id_data_idx" ON "eventualidade" ("semestre_id","data");--> statement-breakpoint
CREATE INDEX "eventualidade_sala_destino_id_data_destino_idx" ON "eventualidade" ("sala_destino_id","data_destino");--> statement-breakpoint
CREATE INDEX "eventualidade_disciplina_turma_id_idx" ON "eventualidade" ("disciplina_turma_id");--> statement-breakpoint
CREATE INDEX "eventualidade_turma_id_idx" ON "eventualidade" ("turma_id");--> statement-breakpoint
CREATE INDEX "eventualidade_registrada_por_idx" ON "eventualidade" ("registrada_por");--> statement-breakpoint
CREATE INDEX "eventualidade_desfeita_por_idx" ON "eventualidade" ("desfeita_por");--> statement-breakpoint
CREATE INDEX "eventualidade_faixa_destino_faixa_horario_id_idx" ON "eventualidade_faixa_destino" ("faixa_horario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "eventualidade_uma_ativa" ON "eventualidade_ocorrencia" ("disciplina_turma_id","data","faixa_horario_id") WHERE "situacao" = 'ativa';--> statement-breakpoint
CREATE INDEX "eventualidade_ocorrencia_faixa_horario_id_idx" ON "eventualidade_ocorrencia" ("faixa_horario_id");--> statement-breakpoint
CREATE INDEX "conta_usuario_id_idx" ON "conta" ("usuario_id");--> statement-breakpoint
CREATE INDEX "registro_historico_entidade_registro_id_idx" ON "registro_historico" ("entidade","registro_id");--> statement-breakpoint
CREATE INDEX "registro_historico_usuario_id_em_idx" ON "registro_historico" ("usuario_id","em" DESC);--> statement-breakpoint
CREATE INDEX "sessao_usuario_id_idx" ON "sessao" ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "usuario_login" ON "usuario" (lower("login"));--> statement-breakpoint
CREATE UNIQUE INDEX "usuario_email" ON "usuario" (lower("email"));--> statement-breakpoint
CREATE INDEX "usuario_papel_papel_id_idx" ON "usuario_papel" ("papel_id");--> statement-breakpoint
CREATE INDEX "versao_mapa_divulgada_por_idx" ON "versao_mapa" ("divulgada_por");--> statement-breakpoint
CREATE INDEX "versao_mapa_item_sala_id_idx" ON "versao_mapa_item" ("sala_id");--> statement-breakpoint
CREATE INDEX "versao_mapa_item_turno_id_idx" ON "versao_mapa_item" ("turno_id");--> statement-breakpoint
ALTER TABLE "ano_letivo_tecnico" ADD CONSTRAINT "ano_letivo_tecnico_primeiro_semestre_id_fkey" FOREIGN KEY ("primeiro_semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "ano_letivo_tecnico" ADD CONSTRAINT "ano_letivo_tecnico_segundo_semestre_id_fkey" FOREIGN KEY ("segundo_semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "dia_sem_aula" ADD CONSTRAINT "dia_sem_aula_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "faixa_horario" ADD CONSTRAINT "faixa_horario_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "faixa_horario" ADD CONSTRAINT "faixa_horario_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");--> statement-breakpoint
ALTER TABLE "aula" ADD CONSTRAINT "aula_disciplina_turma_id_fkey" FOREIGN KEY ("disciplina_turma_id") REFERENCES "disciplina_turma"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "aula" ADD CONSTRAINT "aula_versao_horario_id_fkey" FOREIGN KEY ("versao_horario_id") REFERENCES "versao_horario"("id");--> statement-breakpoint
ALTER TABLE "aula_faixa" ADD CONSTRAINT "aula_faixa_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "aula"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "aula_faixa" ADD CONSTRAINT "aula_faixa_faixa_horario_id_fkey" FOREIGN KEY ("faixa_horario_id") REFERENCES "faixa_horario"("id");--> statement-breakpoint
ALTER TABLE "curso" ADD CONSTRAINT "curso_bloco_referencia_id_fkey" FOREIGN KEY ("bloco_referencia_id") REFERENCES "bloco"("id");--> statement-breakpoint
ALTER TABLE "disciplina" ADD CONSTRAINT "disciplina_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "curso"("id");--> statement-breakpoint
ALTER TABLE "disciplina_turma" ADD CONSTRAINT "disciplina_turma_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turma"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "disciplina_turma" ADD CONSTRAINT "disciplina_turma_disciplina_id_fkey" FOREIGN KEY ("disciplina_id") REFERENCES "disciplina"("id");--> statement-breakpoint
ALTER TABLE "disciplina_turma_docente" ADD CONSTRAINT "disciplina_turma_docente_disciplina_turma_id_fkey" FOREIGN KEY ("disciplina_turma_id") REFERENCES "disciplina_turma"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "disciplina_turma_docente" ADD CONSTRAINT "disciplina_turma_docente_docente_id_fkey" FOREIGN KEY ("docente_id") REFERENCES "docente"("id");--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "curso"("id");--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_turma_origem_id_fkey" FOREIGN KEY ("turma_origem_id") REFERENCES "turma"("id");--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_sala_referencia_id_fkey" FOREIGN KEY ("sala_referencia_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "versao_horario" ADD CONSTRAINT "versao_horario_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "versao_horario" ADD CONSTRAINT "versao_horario_importada_por_fkey" FOREIGN KEY ("importada_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "indisponibilidade_sala" ADD CONSTRAINT "indisponibilidade_sala_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_vistoriado" ADD CONSTRAINT "item_vistoriado_vistoria_id_fkey" FOREIGN KEY ("vistoria_id") REFERENCES "vistoria"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_vistoriado" ADD CONSTRAINT "item_vistoriado_item_vistoria_id_fkey" FOREIGN KEY ("item_vistoria_id") REFERENCES "item_vistoria"("id");--> statement-breakpoint
ALTER TABLE "sala" ADD CONSTRAINT "sala_bloco_id_fkey" FOREIGN KEY ("bloco_id") REFERENCES "bloco"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "vistoria" ADD CONSTRAINT "vistoria_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "vistoria" ADD CONSTRAINT "vistoria_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "aula"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_confirmada_por_fkey" FOREIGN KEY ("confirmada_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "destinacao" ADD CONSTRAINT "destinacao_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "destinacao" ADD CONSTRAINT "destinacao_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "destinacao" ADD CONSTRAINT "destinacao_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");--> statement-breakpoint
ALTER TABLE "destinacao" ADD CONSTRAINT "destinacao_curso_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "curso"("id");--> statement-breakpoint
ALTER TABLE "uso_fixo" ADD CONSTRAINT "uso_fixo_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "uso_fixo" ADD CONSTRAINT "uso_fixo_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "uso_fixo" ADD CONSTRAINT "uso_fixo_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");--> statement-breakpoint
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_reserva_recorrente_id_fkey" FOREIGN KEY ("reserva_recorrente_id") REFERENCES "reserva_recorrente"("id");--> statement-breakpoint
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_cancelada_por_fkey" FOREIGN KEY ("cancelada_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "reserva_faixa" ADD CONSTRAINT "reserva_faixa_faixa_horario_id_fkey" FOREIGN KEY ("faixa_horario_id") REFERENCES "faixa_horario"("id");--> statement-breakpoint
ALTER TABLE "reserva_faixa" ADD CONSTRAINT "reserva_faixa_reserva_id_sala_id_data_situacao_fkey" FOREIGN KEY ("reserva_id","sala_id","data","situacao") REFERENCES "reserva"("id","sala_id","data","situacao") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_disciplina_turma_id_fkey" FOREIGN KEY ("disciplina_turma_id") REFERENCES "disciplina_turma"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turma"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_sala_destino_id_fkey" FOREIGN KEY ("sala_destino_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_registrada_por_fkey" FOREIGN KEY ("registrada_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "eventualidade" ADD CONSTRAINT "eventualidade_desfeita_por_fkey" FOREIGN KEY ("desfeita_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "eventualidade_faixa_destino" ADD CONSTRAINT "eventualidade_faixa_destino_eventualidade_id_fkey" FOREIGN KEY ("eventualidade_id") REFERENCES "eventualidade"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "eventualidade_faixa_destino" ADD CONSTRAINT "eventualidade_faixa_destino_faixa_horario_id_fkey" FOREIGN KEY ("faixa_horario_id") REFERENCES "faixa_horario"("id");--> statement-breakpoint
ALTER TABLE "eventualidade_ocorrencia" ADD CONSTRAINT "eventualidade_ocorrencia_faixa_horario_id_fkey" FOREIGN KEY ("faixa_horario_id") REFERENCES "faixa_horario"("id");--> statement-breakpoint
ALTER TABLE "eventualidade_ocorrencia" ADD CONSTRAINT "eventualidade_ocorrencia_eventualidade_id_disciplina_turma_fkey" FOREIGN KEY ("eventualidade_id","disciplina_turma_id","data","situacao") REFERENCES "eventualidade"("id","disciplina_turma_id","data","situacao") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "conta" ADD CONSTRAINT "conta_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "permissao" ADD CONSTRAINT "permissao_papel_id_fkey" FOREIGN KEY ("papel_id") REFERENCES "papel"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "registro_historico" ADD CONSTRAINT "registro_historico_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "sessao" ADD CONSTRAINT "sessao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usuario_papel" ADD CONSTRAINT "usuario_papel_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usuario_papel" ADD CONSTRAINT "usuario_papel_papel_id_fkey" FOREIGN KEY ("papel_id") REFERENCES "papel"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "versao_mapa" ADD CONSTRAINT "versao_mapa_semestre_id_fkey" FOREIGN KEY ("semestre_id") REFERENCES "semestre"("id");--> statement-breakpoint
ALTER TABLE "versao_mapa" ADD CONSTRAINT "versao_mapa_divulgada_por_fkey" FOREIGN KEY ("divulgada_por") REFERENCES "usuario"("id");--> statement-breakpoint
ALTER TABLE "versao_mapa_item" ADD CONSTRAINT "versao_mapa_item_versao_mapa_id_fkey" FOREIGN KEY ("versao_mapa_id") REFERENCES "versao_mapa"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "versao_mapa_item" ADD CONSTRAINT "versao_mapa_item_sala_id_fkey" FOREIGN KEY ("sala_id") REFERENCES "sala"("id");--> statement-breakpoint
ALTER TABLE "versao_mapa_item" ADD CONSTRAINT "versao_mapa_item_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id");