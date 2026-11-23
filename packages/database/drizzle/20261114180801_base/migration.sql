-- Migração própria (drizzle-kit generate --custom): o que o schema do Drizzle não descreve
-- e que precisa existir antes das tabelas. Copiado de modelagem-aloca/05-banco/03-esquema.sql.

create extension if not exists btree_gist;  -- igualdade de id dentro de restrição de exclusão
--> statement-breakpoint

-- Chave sem acento, sem caixa e com espaços simples (B11). Usa translate em vez da
-- extensão unaccent: é imutável por natureza e funciona em qualquer PostgreSQL.
create function chave_texto(t text) returns text
  language sql immutable parallel safe
  return regexp_replace(trim(translate(lower(t),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')), '\s+', ' ', 'g');
--> statement-breakpoint

-- Mantém atualizado_em nas alterações.
create function tocar_atualizado_em() returns trigger
  language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;
