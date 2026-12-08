-- Cópia do 05-banco/03-esquema.sql do repositório modelagem-aloca (versão de 07/12/2026: nova tabela aula_docente, com o docente de cada grupo da turma dividida em laboratórios, RF021; a de 30/11/2026 trouxe a faixa_padrao).
-- Usada só pelo test/parity.test.ts: as migrações precisam criar o mesmo banco que este SQL.
-- Mudança de propósito no schema: atualize este arquivo, e o modelo na modelagem, no mesmo PR.

-- Esquema do banco do Sistema de Salas do D.A.A (IFAL Campus Maceió)
-- Versão de 11/11/2026. PostgreSQL 18.
-- Fonte: 01-modelo-logico.md e 02-dicionario-de-dados.md, na mesma pasta.
-- Testado com o PGlite 0.5.16 (PostgreSQL 18.6) pelos testes da pasta testes/.

create extension if not exists btree_gist;  -- igualdade de id dentro de restrição de exclusão

-- ============================================================================
-- Funções de apoio
-- ============================================================================

-- Chave sem acento, sem caixa e com espaços simples (B11). Usa translate em vez da
-- extensão unaccent: é imutável por natureza e funciona em qualquer PostgreSQL.
create function chave_texto(t text) returns text
  language sql immutable parallel safe
  return regexp_replace(trim(translate(lower(t),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')), '\s+', ' ', 'g');

-- Mantém atualizado_em nas alterações.
create function tocar_atualizado_em() returns trigger
  language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- ============================================================================
-- Tipos enumerados
-- ============================================================================

create type semestre_situacao as enum ('em_preparacao', 'de_trabalho', 'encerrado');
create type nivel_ensino as enum ('tecnico_integrado', 'subsequente', 'proeja', 'superior');
create type curso_situacao as enum ('ativo', 'inativo');
create type turma_origem_cadastro as enum ('horario_oficial', 'manual');
create type formato_importacao as enum ('pdf', 'planilha');
create type sala_tipo as enum ('convencional', 'laboratorio');
create type sala_situacao as enum ('ativa', 'desativada');
create type vistoria_situacao as enum ('rascunho', 'concluida');
create type origem_sala as enum ('sala_referencia', 'ajuste_disciplina', 'horario_oficial', 'encaixe');
create type serie_tipo as enum ('toda_semana', 'datas_avulsas');
create type finalidade as enum ('aula_extra', 'reposicao', 'evento', 'outra');
create type reserva_situacao as enum ('ativa', 'cancelada');
create type eventualidade_tipo as enum ('turma_fora', 'aula_nao_ocorre', 'troca_na_data', 'remanejamento');
create type eventualidade_situacao as enum ('ativa', 'desfeita');
create type area_sistema as enum ('semestres', 'cadastros', 'vistoria', 'horario_oficial', 'alocacao',
  'disponibilidade_e_reservas', 'mapa_de_salas', 'administracao');
create type nivel_permissao as enum ('sem_acesso', 'consultar', 'consultar_e_alterar');
create type acao_historico as enum ('inclusao', 'alteracao', 'exclusao');

-- ============================================================================
-- Acesso
-- ============================================================================

-- usuario é também a tabela de usuários do Better Auth (B15): id numérico gerado pelo banco,
-- login pelo plugin de nome de usuário, e-mail institucional exigido pela biblioteca.
-- As tabelas da autenticação (sessao, conta, verificacao, segundo_fator) ficam no schema do
-- Drizzle e não entram aqui. As colunas que os plugins pedem em usuario entram, com nome em
-- português: login_exibicao é o displayUsername do plugin de nome de usuário (prova de
-- conceito de 14/11/2026).
create table usuario (
  id               integer generated always as identity primary key,
  nome             text not null,
  login            text not null,
  login_exibicao   text,
  email            text not null,
  email_verificado boolean not null default false,
  ramal            text,
  ativo            boolean not null default true,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now()
);
create unique index usuario_login on usuario (lower(login));
create unique index usuario_email on usuario (lower(email));

create table papel (
  id            integer generated always as identity primary key,
  nome          text not null unique,
  descricao     text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table permissao (
  papel_id integer not null references papel on delete cascade,
  area     area_sistema not null,
  nivel    nivel_permissao not null default 'sem_acesso',
  primary key (papel_id, area)
);

create table usuario_papel (
  usuario_id integer not null references usuario on delete cascade,
  papel_id   integer not null references papel on delete cascade,
  primary key (usuario_id, papel_id)
);
create index on usuario_papel (papel_id);

-- ============================================================================
-- Tempo
-- ============================================================================

create table turno (
  id    smallint primary key,
  nome  text not null unique,
  ordem smallint not null unique
);

create table semestre (
  id                  integer generated always as identity primary key,
  codigo              text not null unique check (codigo ~ '^[0-9]{4}\.[12]$'),
  inicio              date not null,
  fim                 date not null,
  situacao            semestre_situacao not null default 'em_preparacao',
  heranca_aplicada_em timestamptz,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  check (fim > inicio),
  exclude using gist (daterange(inicio, fim, '[]') with &&)
);
create unique index semestre_um_de_trabalho on semestre ((true)) where situacao = 'de_trabalho';

create table ano_letivo_tecnico (
  id                   integer generated always as identity primary key,
  primeiro_semestre_id integer not null unique references semestre,
  segundo_semestre_id  integer not null unique references semestre,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now(),
  check (primeiro_semestre_id <> segundo_semestre_id)
);

create table dia_sem_aula (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre on delete cascade,
  data          date not null,
  motivo        text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (semestre_id, data)
);

create table faixa_horario (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre on delete cascade,
  turno_id      smallint not null references turno,
  ordem         smallint not null check (ordem between 1 and 8),
  inicio        time not null,
  fim           time not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim > inicio),
  unique (semestre_id, turno_id, ordem)
);
create index on faixa_horario (turno_id);

-- Faixa de horário padrão da instituição: o modelo que cada semestre copia.
create table faixa_padrao (
  id            integer generated always as identity primary key,
  turno_id      smallint not null references turno,
  ordem         smallint not null check (ordem between 1 and 8),
  inicio        time not null,
  fim           time not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim > inicio),
  unique (turno_id, ordem)
);

-- ============================================================================
-- Campus e vistoria
-- ============================================================================

create table bloco (
  id            integer generated always as identity primary key,
  sigla         text not null unique check (sigla = upper(sigla)),
  nome          text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table sala (
  id              integer generated always as identity primary key,
  bloco_id        integer not null references bloco on delete restrict,  -- RN08
  codigo          text not null unique check (codigo = upper(codigo)),   -- RN06
  andar           smallint not null,
  tipo            sala_tipo not null default 'convencional',
  nome_no_horario text unique,                                           -- RF029
  situacao        sala_situacao not null default 'ativa',                -- RN11
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
create index on sala (bloco_id);

create table indisponibilidade_sala (
  id            integer generated always as identity primary key,
  sala_id       integer not null references sala on delete cascade,
  de            date not null,
  ate           date not null,
  motivo        text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (ate >= de),
  exclude using gist (sala_id with =, daterange(de, ate, '[]') with &&)  -- RN12
);

create table item_vistoria (
  id            integer generated always as identity primary key,
  nome          text not null,
  no_formulario boolean not null default true,
  ordem         smallint not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index item_vistoria_nome on item_vistoria (lower(nome));

create table vistoria (
  id                       integer generated always as identity primary key,
  sala_id                  integer not null references sala,
  semestre_id              integer not null references semestre,
  situacao                 vistoria_situacao not null default 'rascunho',
  data                     date,
  cadeiras_presentes       integer check (cadeiras_presentes >= 0),
  cadeiras_com_problema    integer not null default 0 check (cadeiras_com_problema >= 0),
  cadeiras_nao_verificadas integer not null default 0 check (cadeiras_nao_verificadas >= 0),
  cadeiras_em_condicoes    integer generated always as
                             (cadeiras_presentes - cadeiras_com_problema - cadeiras_nao_verificadas) stored,
  observacoes              text,
  concluida_em             timestamptz,
  criado_em                timestamptz not null default now(),
  atualizado_em            timestamptz not null default now(),
  unique (sala_id, semestre_id),
  check (cadeiras_com_problema + cadeiras_nao_verificadas <= cadeiras_presentes),
  check ((situacao = 'concluida') = (concluida_em is not null)),
  check (situacao = 'rascunho' or (cadeiras_presentes is not null and cadeiras_nao_verificadas = 0))  -- RN50
);
create index on vistoria (semestre_id);

create table item_vistoriado (
  vistoria_id      integer not null references vistoria on delete cascade,
  item_vistoria_id integer not null references item_vistoria,
  total_presente   integer not null default 0 check (total_presente >= 0),
  com_problema     integer not null default 0 check (com_problema >= 0),
  nao_verificados  integer not null default 0 check (nao_verificados >= 0),
  em_condicoes     integer generated always as (total_presente - com_problema - nao_verificados) stored,
  problema         text,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  primary key (vistoria_id, item_vistoria_id),
  check (com_problema + nao_verificados <= total_presente)
);
create index on item_vistoriado (item_vistoria_id);

-- ============================================================================
-- Estrutura acadêmica e horário oficial
-- ============================================================================

create table curso (
  id                  integer generated always as identity primary key,
  sigla               text not null unique,
  nome                text not null,
  nivel               nivel_ensino not null,
  situacao            curso_situacao not null default 'ativo',
  bloco_referencia_id integer references bloco,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now()
);
create index on curso (bloco_referencia_id);

create table disciplina (
  id            integer generated always as identity primary key,
  curso_id      integer not null references curso,
  nome          text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index disciplina_nome_no_curso on disciplina (curso_id, chave_texto(nome));  -- RF024

create table disciplina_fora_da_sala (
  id            integer generated always as identity primary key,
  nome          text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index disciplina_fora_nome on disciplina_fora_da_sala (chave_texto(nome));  -- decisão 13

create table docente (
  id            integer generated always as identity primary key,
  nome          text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index docente_nome on docente (chave_texto(nome));

create table turma (
  id                     integer generated always as identity primary key,
  semestre_id            integer not null references semestre,
  curso_id               integer not null references curso,
  turno_id               smallint not null references turno,
  nome                   text not null,
  origem_cadastro        turma_origem_cadastro not null,
  de_ingresso            boolean not null default false,
  reoferta               boolean not null default false,
  vagas_ofertadas        integer check (vagas_ofertadas >= 0),
  turma_origem_id        integer references turma,
  aprovados_turma_origem integer check (aprovados_turma_origem >= 0),
  repetentes_no_ano         integer check (repetentes_no_ano >= 0),
  estimativa_alunos      integer check (estimativa_alunos >= 0),
  sala_referencia_id     integer references sala,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now(),
  check (turma_origem_id <> id)
);
create unique index turma_nome_no_semestre on turma (semestre_id, lower(nome));  -- RN07
create index on turma (curso_id);
create index on turma (turno_id);
create index on turma (turma_origem_id);
create index on turma (sala_referencia_id);

create table disciplina_turma (
  id                integer generated always as identity primary key,
  turma_id          integer not null references turma on delete cascade,
  disciplina_id     integer not null references disciplina,
  quantidade_alunos integer check (quantidade_alunos > 0),
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now(),
  unique (turma_id, disciplina_id)
);
create index on disciplina_turma (disciplina_id);

create table disciplina_turma_docente (
  disciplina_turma_id integer not null references disciplina_turma on delete cascade,
  docente_id          integer not null references docente,
  primary key (disciplina_turma_id, docente_id)
);
create index on disciplina_turma_docente (docente_id);

create table versao_horario (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre,
  numero        integer not null check (numero > 0),
  arquivo       text not null,
  formato       formato_importacao not null,
  importada_em  timestamptz not null default now(),
  importada_por integer not null references usuario,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (semestre_id, numero)
);
create index on versao_horario (importada_por);

create table aula (
  id                     integer generated always as identity primary key,
  disciplina_turma_id    integer not null references disciplina_turma on delete cascade,
  dia_semana             smallint not null check (dia_semana between 1 and 6),
  laboratorio_no_horario text,
  versao_horario_id      integer references versao_horario,
  vigente_desde          date not null,
  vigente_ate            date,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now(),
  check (vigente_ate is null or vigente_ate >= vigente_desde)
);
create index on aula (disciplina_turma_id, dia_semana);
create index on aula (versao_horario_id);

create table aula_faixa (
  aula_id          integer not null references aula on delete cascade,
  faixa_horario_id integer not null references faixa_horario,
  primary key (aula_id, faixa_horario_id)
);
create index on aula_faixa (faixa_horario_id);

-- Docentes da própria aula, na turma dividida em laboratórios na mesma faixa (RF021). Sem linhas
-- aqui, a aula tem os docentes da disciplina da turma.
create table aula_docente (
  aula_id    integer not null references aula on delete cascade,
  docente_id integer not null references docente,
  primary key (aula_id, docente_id)
);
create index on aula_docente (docente_id);

-- ============================================================================
-- Alocação e usos do semestre
-- ============================================================================

create table alocacao (
  id             integer generated always as identity primary key,
  aula_id        integer not null references aula on delete cascade,
  sala_id        integer not null references sala,
  origem         origem_sala not null,
  vigente_desde  date not null,
  vigente_ate    date,
  confirmada_por integer not null references usuario,  -- RN18
  confirmada_em  timestamptz not null default now(),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  check (vigente_ate is null or vigente_ate >= vigente_desde),
  exclude using gist (aula_id with =, sala_id with =,
                      daterange(vigente_desde, vigente_ate, '[]') with &&)  -- RN23
);
create index on alocacao (sala_id, vigente_desde);
create index on alocacao (confirmada_por);

-- Sala de referência da turma em cada vigência. turma.sala_referencia_id guarda a da
-- vigência mais recente; a aula gravada depois recebe, em cada data, a que valia nela.
create table turma_sala_referencia (
  id            integer generated always as identity primary key,
  turma_id      integer not null references turma on delete cascade,
  sala_id       integer not null references sala,
  vigente_desde date not null,
  vigente_ate   date,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (vigente_ate is null or vigente_ate >= vigente_desde),
  exclude using gist (turma_id with =, daterange(vigente_desde, vigente_ate, '[]') with &&)  -- RN23
);
create index on turma_sala_referencia (sala_id);

create table uso_fixo (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre,
  sala_id       integer not null references sala,
  turno_id      smallint not null references turno,
  atividade     text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (semestre_id, sala_id, turno_id)
);
create index on uso_fixo (sala_id);
create index on uso_fixo (turno_id);

create table destinacao (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre,
  sala_id       integer not null references sala,
  turno_id      smallint not null references turno,
  curso_id      integer not null references curso,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (semestre_id, sala_id, turno_id)
);
create index on destinacao (sala_id);
create index on destinacao (turno_id);
create index on destinacao (curso_id);

create table configuracao (
  id                    boolean primary key default true check (id),
  limite_sobra_cadeiras numeric(3,2) not null default 0.50
                          check (limite_sobra_cadeiras between 0.10 and 0.90)  -- RN26
);

-- ============================================================================
-- Reservas
-- ============================================================================

create table reserva_recorrente (
  id            integer generated always as identity primary key,
  tipo          serie_tipo not null,
  dia_semana    smallint check (dia_semana between 1 and 6),
  de            date,
  ate           date,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((tipo = 'toda_semana') = (dia_semana is not null and de is not null and ate is not null)),
  check (ate >= de)
);

create table reserva (
  id                          integer generated always as identity primary key,
  semestre_id                 integer not null references semestre,
  sala_id                     integer not null references sala,
  data                        date not null,
  responsavel_nome            text not null,
  responsavel_vinculo         text not null,
  responsavel_contato         text,
  finalidade                  finalidade not null,
  participantes_previstos     integer not null check (participantes_previstos > 0),
  acima_capacidade_confirmada boolean not null default false,  -- RN39
  autorizacao_arquivo         text,
  reserva_recorrente_id       integer references reserva_recorrente,
  situacao                    reserva_situacao not null default 'ativa',
  motivo_cancelamento         text,
  cancelada_em                timestamptz,
  cancelada_por               integer references usuario,
  criado_em                   timestamptz not null default now(),
  atualizado_em               timestamptz not null default now(),
  unique (id, sala_id, data, situacao),  -- alvo da chave composta de reserva_faixa (B7)
  check ((situacao = 'cancelada') =
         (motivo_cancelamento is not null and cancelada_em is not null and cancelada_por is not null))  -- RN41
);
create index on reserva (semestre_id);
create index on reserva (sala_id, data) where situacao = 'ativa';
create index on reserva (reserva_recorrente_id);
create index on reserva (cancelada_por);

create table reserva_faixa (
  reserva_id       integer not null,
  faixa_horario_id integer not null references faixa_horario,
  sala_id          integer not null,
  data             date not null,
  situacao         reserva_situacao not null,
  primary key (reserva_id, faixa_horario_id),
  foreign key (reserva_id, sala_id, data, situacao)
    references reserva (id, sala_id, data, situacao) on update cascade on delete cascade
);
create unique index reserva_faixa_um_uso on reserva_faixa (sala_id, data, faixa_horario_id)
  where situacao = 'ativa';  -- RN31
create index on reserva_faixa (faixa_horario_id);

-- ============================================================================
-- Agenda acadêmica: eventualidades
-- ============================================================================

create table eventualidade (
  id                  integer generated always as identity primary key,
  semestre_id         integer not null references semestre,
  tipo                eventualidade_tipo not null,
  situacao            eventualidade_situacao not null default 'ativa',
  motivo              text not null,
  data                date not null,
  disciplina_turma_id integer references disciplina_turma,
  turma_id            integer references turma,
  turno_id            smallint references turno,
  sala_destino_id     integer references sala,
  data_destino        date,
  registrada_em       timestamptz not null default now(),
  registrada_por      integer not null references usuario,
  desfeita_em         timestamptz,
  desfeita_por        integer references usuario,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  unique (id, disciplina_turma_id, data, situacao),  -- alvo da chave composta de eventualidade_ocorrencia (B7)
  check ((situacao = 'desfeita') = (desfeita_em is not null and desfeita_por is not null)),  -- RN55
  check (case tipo
    when 'turma_fora'      then turma_id is not null and turno_id is not null and disciplina_turma_id is null
                                and sala_destino_id is null and data_destino is null
    when 'aula_nao_ocorre' then disciplina_turma_id is not null and turma_id is null and turno_id is null
                                and sala_destino_id is null and data_destino is null
    when 'troca_na_data'   then disciplina_turma_id is not null and turma_id is null and turno_id is null
                                and sala_destino_id is not null and data_destino is null
    when 'remanejamento'   then disciplina_turma_id is not null and turma_id is null and turno_id is null
                                and sala_destino_id is not null and data_destino is not null
  end)
);
create unique index turma_fora_uma_ativa on eventualidade (turma_id, data, turno_id)
  where tipo = 'turma_fora' and situacao = 'ativa';
create index on eventualidade (semestre_id, data);
create index on eventualidade (sala_destino_id, data_destino);
create index on eventualidade (disciplina_turma_id);
create index on eventualidade (turma_id);
create index on eventualidade (registrada_por);
create index on eventualidade (desfeita_por);

create table eventualidade_ocorrencia (
  eventualidade_id    integer not null,
  faixa_horario_id    integer not null references faixa_horario,
  disciplina_turma_id integer not null,
  data                date not null,
  situacao            eventualidade_situacao not null,
  primary key (eventualidade_id, faixa_horario_id),
  foreign key (eventualidade_id, disciplina_turma_id, data, situacao)
    references eventualidade (id, disciplina_turma_id, data, situacao) on update cascade on delete cascade
);
create unique index eventualidade_uma_ativa on eventualidade_ocorrencia (disciplina_turma_id, data, faixa_horario_id)
  where situacao = 'ativa';  -- RN54
create index on eventualidade_ocorrencia (faixa_horario_id);

create table eventualidade_faixa_destino (
  eventualidade_id integer not null references eventualidade on delete cascade,
  faixa_horario_id integer not null references faixa_horario,
  primary key (eventualidade_id, faixa_horario_id)
);
create index on eventualidade_faixa_destino (faixa_horario_id);

-- ============================================================================
-- Divulgação
-- ============================================================================

create table versao_mapa (
  id            integer generated always as identity primary key,
  semestre_id   integer not null references semestre,
  numero        integer not null check (numero > 0),
  divulgada_em  timestamptz not null default now(),
  divulgada_por integer not null references usuario,
  observacao    text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (semestre_id, numero)
);
create index on versao_mapa (divulgada_por);

create table versao_mapa_item (
  versao_mapa_id integer not null references versao_mapa on delete cascade,
  sala_id        integer not null references sala,
  turno_id       smallint not null references turno,
  conteudo       text not null,
  primary key (versao_mapa_id, sala_id, turno_id)
);
create index on versao_mapa_item (sala_id);
create index on versao_mapa_item (turno_id);

-- ============================================================================
-- Histórico (RNF013)
-- ============================================================================

create table registro_historico (
  id          bigint generated always as identity primary key,
  em          timestamptz not null default now(),
  usuario_id  integer not null references usuario,
  entidade    text not null,
  registro_id text not null,
  acao        acao_historico not null,
  antes       jsonb,
  depois      jsonb,
  detalhe     text
);
create index on registro_historico (entidade, registro_id);
create index on registro_historico (usuario_id, em desc);

-- Grava uma linha de histórico por inclusão, alteração ou exclusão.
-- O usuário vem de app.usuario_id, informado pela aplicação em cada transação:
--   select set_config('app.usuario_id', '12', true);
-- Sem ele, a gravação é recusada. Os argumentos do gatilho são as colunas da chave
-- (padrão: id); app.detalhe, se informado, vai para a coluna detalhe.
create function registrar_historico() returns trigger
  language plpgsql as $$
declare
  v_usuario integer := nullif(current_setting('app.usuario_id', true), '')::integer;
  v_linha   jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_chave   text;
begin
  -- A autenticação (Better Auth) altera a linha do próprio usuário fora das transações da
  -- aplicação, como ao ligar o segundo fator. Nesse caso, o autor é o próprio usuário (B15).
  -- Incluir e excluir usuário continuam exigindo o autor: isso só acontece pela Administração.
  if v_usuario is null and tg_table_name = 'usuario' and tg_op = 'UPDATE' then
    v_usuario := (v_linha ->> 'id')::integer;
  end if;
  if v_usuario is null then
    raise exception 'Alteração em % sem usuário: informe app.usuario_id na transação (RNF013)', tg_table_name;
  end if;
  select string_agg(v_linha ->> k.coluna, ':' order by k.ordem) into v_chave
    from unnest(tg_argv) with ordinality as k(coluna, ordem);
  insert into registro_historico (usuario_id, entidade, registro_id, acao, antes, depois, detalhe)
  values (v_usuario, tg_table_name, coalesce(v_chave, v_linha ->> 'id'),
          (case tg_op when 'INSERT' then 'inclusao' when 'UPDATE' then 'alteracao' else 'exclusao' end)::acao_historico,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('app.detalhe', true), ''));
  return null;
end $$;

-- Gatilhos de histórico e de atualizado_em em todas as tabelas de negócio.
-- Ficam de fora registro_historico, configuracao e turno (tabela fixa).
do $$
declare
  t record;
  argumentos text;
begin
  for t in select * from (values
      ('usuario', null), ('papel', null), ('permissao', 'papel_id,area'), ('usuario_papel', 'usuario_id,papel_id'),
      ('semestre', null), ('ano_letivo_tecnico', null), ('dia_sem_aula', null), ('faixa_horario', null), ('faixa_padrao', null),
      ('bloco', null), ('sala', null), ('indisponibilidade_sala', null), ('item_vistoria', null),
      ('vistoria', null), ('item_vistoriado', 'vistoria_id,item_vistoria_id'),
      ('curso', null), ('disciplina', null), ('disciplina_fora_da_sala', null), ('docente', null),
      ('turma', null), ('disciplina_turma', null), ('disciplina_turma_docente', 'disciplina_turma_id,docente_id'),
      ('versao_horario', null), ('aula', null), ('aula_faixa', 'aula_id,faixa_horario_id'), ('aula_docente', 'aula_id,docente_id'),
      ('alocacao', null), ('turma_sala_referencia', null), ('uso_fixo', null), ('destinacao', null),
      ('reserva_recorrente', null), ('reserva', null), ('reserva_faixa', 'reserva_id,faixa_horario_id'),
      ('eventualidade', null), ('eventualidade_ocorrencia', 'eventualidade_id,faixa_horario_id'),
      ('eventualidade_faixa_destino', 'eventualidade_id,faixa_horario_id'),
      ('versao_mapa', null), ('versao_mapa_item', 'versao_mapa_id,sala_id,turno_id')
    ) as x(tabela, chave)
  loop
    select coalesce(string_agg(quote_literal(c), ', '), '') into argumentos
      from unnest(string_to_array(t.chave, ',')) as c;
    execute format('create trigger historico after insert or update or delete on %I
                    for each row execute function registrar_historico(%s)', t.tabela, argumentos);
    if exists (select 1 from information_schema.columns
               where table_name = t.tabela and column_name = 'atualizado_em') then
      execute format('create trigger atualizado_em before update on %I
                      for each row execute function tocar_atualizado_em()', t.tabela);
    end if;
  end loop;
end $$;

-- ============================================================================
-- Valores calculados (B4)
-- ============================================================================

-- Capacidade: cadeiras em condições de uso da vistoria concluída mais recente (RN09).
-- Nula quando a sala não tem vistoria concluída: capacidade desconhecida, não zero (RN10, RN50).
create view vw_capacidade_sala as
select sa.id as sala_id, uv.id as vistoria_id, uv.semestre_id, uv.cadeiras_em_condicoes as capacidade
from sala sa
left join lateral (
  select v.id, v.semestre_id, v.cadeiras_em_condicoes
  from vistoria v join semestre s on s.id = v.semestre_id
  where v.sala_id = sa.id and v.situacao = 'concluida'
  order by s.inicio desc, v.concluida_em desc
  limit 1
) uv on true;

-- Defeitos: itens com problema na mesma vistoria (RN13).
create view vw_defeito_sala as
select c.sala_id, iv.nome as item, i.com_problema, i.problema
from vw_capacidade_sala c
join item_vistoriado i on i.vistoria_id = c.vistoria_id
join item_vistoria iv on iv.id = i.item_vistoria_id
where i.com_problema > 0;

-- Quantidade de alunos considerada da aula (RN15) e da turma (RN16). Nula quando desconhecida (RN17).
create view vw_quantidade_aula as
select a.id as aula_id, coalesce(dt.quantidade_alunos, t.estimativa_alunos) as quantidade_considerada
from aula a
join disciplina_turma dt on dt.id = a.disciplina_turma_id
join turma t on t.id = dt.turma_id;

create view vw_quantidade_turma as
select t.id as turma_id, greatest(t.estimativa_alunos, max(dt.quantidade_alunos)) as quantidade_considerada
from turma t
left join disciplina_turma dt on dt.turma_id = t.id
group by t.id;

-- Aulas que não usam a sala de referência: disciplina fora da sala ou laboratório (RN32).
create view vw_aula_fora_da_sala as
select a.id as aula_id,
       case when a.laboratorio_no_horario is not null then 'laboratorio' else 'disciplina_fora_da_sala' end as motivo
from aula a
join disciplina_turma dt on dt.id = a.disciplina_turma_id
join disciplina d on d.id = dt.disciplina_id
where a.laboratorio_no_horario is not null
   or exists (select 1 from disciplina_fora_da_sala f where chave_texto(f.nome) = chave_texto(d.nome));

-- Usos de uma sala entre duas datas, uma linha por data, faixa e uso (RN31, RN52).
-- É a base da agenda acadêmica e da conferência de conflito antes de gravar um uso.
-- tipo: aula, troca_na_data, remanejamento, uso_fixo, indisponivel ou reserva.
create function uso_da_sala(p_sala integer, p_de date, p_ate date)
  returns table (data date, faixa_horario_id integer, tipo text, referencia_id integer)
  language sql stable as $$
  with dias as (
    select d::date as data, s.id as semestre_id, extract(isodow from d)::smallint as dia_semana,
           exists (select 1 from dia_sem_aula x where x.semestre_id = s.id and x.data = d::date) as sem_aula  -- RN36
    from generate_series(p_de, p_ate, interval '1 day') as d
    join semestre s on d::date between s.inicio and s.fim
  )
  -- aulas com a sala alocada na data, menos as liberadas por dia sem aula ou eventualidade
  select di.data, af.faixa_horario_id, 'aula', a.id
  from dias di
  join aula a on a.dia_semana = di.dia_semana
             and di.data >= a.vigente_desde and (a.vigente_ate is null or di.data <= a.vigente_ate)
  join disciplina_turma dt on dt.id = a.disciplina_turma_id
  join turma t on t.id = dt.turma_id and t.semestre_id = di.semestre_id
  join aula_faixa af on af.aula_id = a.id
  join faixa_horario f on f.id = af.faixa_horario_id
  join alocacao al on al.aula_id = a.id and al.sala_id = p_sala
                  and di.data >= al.vigente_desde and (al.vigente_ate is null or di.data <= al.vigente_ate)  -- RN23
  where not di.sem_aula
    and not exists (select 1 from eventualidade e                                     -- turma fora (RN34)
                    where e.tipo = 'turma_fora' and e.situacao = 'ativa'
                      and e.turma_id = dt.turma_id and e.data = di.data and e.turno_id = f.turno_id)
    and not exists (select 1 from eventualidade_ocorrencia eo                         -- RN34, RN53
                    where eo.situacao = 'ativa' and eo.disciplina_turma_id = a.disciplina_turma_id
                      and eo.data = di.data and eo.faixa_horario_id = af.faixa_horario_id)
  union all
  -- troca de sala numa data que traz a aula para esta sala
  select eo.data, eo.faixa_horario_id, 'troca_na_data', e.id
  from eventualidade e
  join eventualidade_ocorrencia eo on eo.eventualidade_id = e.id
  where e.tipo = 'troca_na_data' and e.situacao = 'ativa' and e.sala_destino_id = p_sala
    and e.data between p_de and p_ate
  union all
  -- remanejamento que traz a aula para esta sala
  select e.data_destino, fd.faixa_horario_id, 'remanejamento', e.id
  from eventualidade e
  join eventualidade_faixa_destino fd on fd.eventualidade_id = e.id
  where e.tipo = 'remanejamento' and e.situacao = 'ativa' and e.sala_destino_id = p_sala
    and e.data_destino between p_de and p_ate
  union all
  -- uso fixo: todas as faixas do turno (RN33)
  select di.data, f.id, 'uso_fixo', u.id
  from dias di
  join uso_fixo u on u.semestre_id = di.semestre_id and u.sala_id = p_sala
  join faixa_horario f on f.semestre_id = di.semestre_id and f.turno_id = u.turno_id
  where not di.sem_aula and di.dia_semana between 1 and 6
  union all
  -- indisponibilidade: todas as faixas do intervalo (RN12)
  select di.data, f.id, 'indisponivel', i.id
  from dias di
  join indisponibilidade_sala i on i.sala_id = p_sala and di.data between i.de and i.ate
  join faixa_horario f on f.semestre_id = di.semestre_id
  union all
  -- reservas ativas (RN35)
  select rf.data, rf.faixa_horario_id, 'reserva', rf.reserva_id
  from reserva_faixa rf
  where rf.sala_id = p_sala and rf.situacao = 'ativa' and rf.data between p_de and p_ate
$$;

-- ============================================================================
-- Carga inicial
-- ============================================================================

insert into turno (id, nome, ordem) values (1, 'Manhã', 1), (2, 'Tarde', 2), (3, 'Noite', 3);
insert into configuracao default values;
