-- Migração própria (drizzle-kit generate --custom): o que o Drizzle não descreve.
-- Os textos abaixo são cópia do 05-banco/03-esquema.sql da modelagem, sem mudança, para a
-- conferência com o modelo (test/paridade.test.ts) comparar as funções e as visões.

-- ============================================================================
-- Intervalos que não se sobrepõem (restrições de exclusão)
-- ============================================================================

alter table semestre
  add constraint semestre_daterange_excl
  exclude using gist (daterange(inicio, fim, '[]') with &&);
--> statement-breakpoint
alter table indisponibilidade_sala
  add constraint indisponibilidade_sala_sala_id_daterange_excl
  exclude using gist (sala_id with =, daterange(de, ate, '[]') with &&);  -- RN12
--> statement-breakpoint
alter table alocacao
  add constraint alocacao_aula_id_sala_id_daterange_excl
  exclude using gist (aula_id with =, sala_id with =,
                      daterange(vigente_desde, vigente_ate, '[]') with &&);  -- RN23
--> statement-breakpoint
-- ============================================================================
-- Histórico (RNF013)
-- ============================================================================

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
--> statement-breakpoint

-- Gatilhos de histórico e de atualizado_em em todas as tabelas de negócio.
-- Ficam de fora registro_historico, configuracao e turno (tabela fixa).
do $$
declare
  t record;
  argumentos text;
begin
  for t in select * from (values
      ('usuario', null), ('papel', null), ('permissao', 'papel_id,area'), ('usuario_papel', 'usuario_id,papel_id'),
      ('semestre', null), ('ano_letivo_tecnico', null), ('dia_sem_aula', null), ('faixa_horario', null),
      ('bloco', null), ('sala', null), ('indisponibilidade_sala', null), ('item_vistoria', null),
      ('vistoria', null), ('item_vistoriado', 'vistoria_id,item_vistoria_id'),
      ('curso', null), ('disciplina', null), ('disciplina_fora_da_sala', null), ('docente', null),
      ('turma', null), ('disciplina_turma', null), ('disciplina_turma_docente', 'disciplina_turma_id,docente_id'),
      ('versao_horario', null), ('aula', null), ('aula_faixa', 'aula_id,faixa_horario_id'),
      ('alocacao', null), ('uso_fixo', null), ('destinacao', null),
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
--> statement-breakpoint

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
--> statement-breakpoint

-- Defeitos: itens com problema na mesma vistoria (RN13).
create view vw_defeito_sala as
select c.sala_id, iv.nome as item, i.com_problema, i.problema
from vw_capacidade_sala c
join item_vistoriado i on i.vistoria_id = c.vistoria_id
join item_vistoria iv on iv.id = i.item_vistoria_id
where i.com_problema > 0;
--> statement-breakpoint

-- Quantidade de alunos considerada da aula (RN15) e da turma (RN16). Nula quando desconhecida (RN17).
create view vw_quantidade_aula as
select a.id as aula_id, coalesce(dt.quantidade_alunos, t.estimativa_alunos) as quantidade_considerada
from aula a
join disciplina_turma dt on dt.id = a.disciplina_turma_id
join turma t on t.id = dt.turma_id;
--> statement-breakpoint

create view vw_quantidade_turma as
select t.id as turma_id, greatest(t.estimativa_alunos, max(dt.quantidade_alunos)) as quantidade_considerada
from turma t
left join disciplina_turma dt on dt.turma_id = t.id
group by t.id;
--> statement-breakpoint

-- Aulas que não usam a sala de referência: disciplina fora da sala ou laboratório (RN32).
create view vw_aula_fora_da_sala as
select a.id as aula_id,
       case when a.laboratorio_no_horario is not null then 'laboratorio' else 'disciplina_fora_da_sala' end as motivo
from aula a
join disciplina_turma dt on dt.id = a.disciplina_turma_id
join disciplina d on d.id = dt.disciplina_id
where a.laboratorio_no_horario is not null
   or exists (select 1 from disciplina_fora_da_sala f where chave_texto(f.nome) = chave_texto(d.nome));
--> statement-breakpoint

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
