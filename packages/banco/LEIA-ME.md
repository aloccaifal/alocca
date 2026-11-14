# @aloca/banco

Schema do Drizzle, migrações e acesso ao banco (PostgreSQL 18). O modelo de referência é o `05-banco` do repositório `modelagem-aloca`.

## Situação

**Fase 0 (prova de conceito), 14/11/2026.** O pacote tem só as tabelas da prova de conceito:

- `turno`;
- `usuario`;
- as tabelas do Better Auth: `sessao`, `conta` e `verificacao`.

As 38 tabelas do modelo entram na fase 1.

## Comandos

Na raiz do repositório:

| Comando | O que faz |
|---|---|
| `pnpm db:subir` / `pnpm db:descer` | Sobe e para o PostgreSQL 18 do `docker-compose.yml` |
| `pnpm db:gerar` | Gera a migração a partir do schema (`drizzle-kit generate`) |
| `pnpm db:gerar:sql -- --name nome` | Cria uma migração SQL vazia, para o que o Drizzle não descreve |
| `pnpm db:migrar` | Aplica as migrações no banco do `DATABASE_URL` |
| `pnpm db:estudio` | Abre o Drizzle Studio |
| `pnpm test:banco` | Testes do banco no PGlite (PostgreSQL 18 embutido, sem Docker) |

Copie `.env.example` para `.env` antes de usar o banco local.

## Migrações

As migrações ficam em `drizzle/`, uma pasta por migração. A ordem importa:

1. `*_base` (própria): extensão `btree_gist` e as funções `chave_texto` e `tocar_atualizado_em`, que as tabelas usam;
2. `*_tabelas` (gerada pelo Drizzle Kit a partir de `src/schema`);
3. `*_regras` (própria): gatilhos e, na fase 2, restrições de exclusão, histórico, visões e `uso_da_sala`.

Migração gerada não se edita à mão. Para mudar uma tabela, mude o schema e rode `pnpm db:gerar`.

## Decisões da prova de conceito

- **Drizzle 1.0:** o `drizzle()` não recebe mais o `schema`. As consultas relacionais usam `relations`, a partir da fase 1.
- **Better Auth:**
  - recebe o schema pelo adaptador, com os nomes em português mapeados em `fields`, e o id numérico vem do banco (`generateId: "serial"`);
  - roda com `validateSchema: false`, porque o modelo não tem colunas que não usamos: a imagem do usuário e os tokens de OAuth da conta. Os fluxos que usamos (cadastro, entrada pelo login e sessão) são garantidos pelo teste `test/autenticacao.test.ts`.
- **`usuario.login_exibicao`:** o plugin de nome de usuário do Better Auth exige essa coluna (`displayUsername`), com o login como a pessoa digitou.
