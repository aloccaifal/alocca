# @aloca/banco

Schema do Drizzle, migrações e acesso ao banco (PostgreSQL 18). O modelo de referência é o `05-banco` do repositório `modelagem-aloca`.

## Situação

**Fase 1 (schema por área), 14/11/2026.**
- **Schema:** as 38 tabelas do modelo e as 3 do Better Auth (`sessao`, `conta` e `verificacao`), com os 17 tipos enumerados, as 64 chaves estrangeiras do modelo, os `check`, os índices e as colunas calculadas.
- **Relações:** prontas para as consultas relacionais (`db.query`).
- **Fase 2:** entra na migração `regras` o que o Drizzle não descreve:
  - as restrições de exclusão;
  - o histórico;
  - os gatilhos das outras tabelas;
  - as visões;
  - `uso_da_sala`.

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

**Quem migrou o banco local na fase 0:** a migração `tabelas` foi refeita na fase 1. Apague o volume e migre de novo:

```bash
docker compose down -v
```
```bash
pnpm db:subir
```
```bash
pnpm db:migrar
```

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `src/schema/enums.ts` | Os 17 tipos enumerados e um tipo TypeScript para cada um |
| `src/schema/tempo.ts` | Área 1: semestre, ano letivo do técnico, dia sem aula, turno, faixa de horário |
| `src/schema/academica.ts` | Área 2: curso, disciplina, docente, turma, versão do horário, aula |
| `src/schema/campus.ts` | Área 3: bloco, sala, indisponibilidade, itens de vistoria, vistoria |
| `src/schema/alocacao.ts` | Área 4: alocação, uso fixo, destinação, configuração |
| `src/schema/reservas.ts` | Área 5: reserva recorrente, reserva, faixas da reserva |
| `src/schema/eventualidades.ts` | Área 6: eventualidade, ocorrências, faixas de destino |
| `src/schema/acesso.ts` | Área 7: versão do mapa, usuário, papel, permissão, histórico e as tabelas do Better Auth |
| `src/schema/visoes.ts` | As 5 visões, só declaradas (`.existing()`) para consulta com tipos |
| `src/schema/comum.ts` | Colunas repetidas: `id`, `criado_em`, `atualizado_em` |
| `src/relacoes.ts` | Relações do Drizzle 1.0 para `db.query` |

Cada tabela exporta dois tipos: o da linha lida (`Semestre`) e o da inclusão (`NovoSemestre`).

## Convenções do schema

- **Nomes:**
  - tabelas e colunas iguais às do `03-esquema.sql`, em português e `snake_case`, sempre escritas por extenso;
  - no TypeScript, as propriedades em `camelCase`.
- **Restrições:** chaves estrangeiras, `unique`, `check` e índices têm o nome que o PostgreSQL daria ao `03-esquema.sql`, como `vistoria_check2` e `faixa_horario_turno_id_idx`. Assim, a conferência da fase 2 compara os dois bancos sem diferença de nome.
- **Índice com `desc`:** escreva `.desc().nullsFirst()`. Sem o `nullsFirst`, o Drizzle Kit grava `NULLS LAST`, que não é o padrão do PostgreSQL.
- **Coluna calculada:** a expressão vai em SQL puro, com o nome das colunas, como em `generatedAlwaysAs(sql\`total_presente - com_problema\`)`. O Drizzle Kit grava `STORED`.
- **Relações:**
  - toda chave estrangeira tem uma relação `one`;
  - o nome da relação não pode repetir o de uma coluna, por isso as chaves de autor sem `_id` viram `confirmadaPorUsuario`, `canceladaPorUsuario` e assim por diante;
  - as tabelas de ligação sem dados próprios viram muitos-para-muitos com `through`, como `aula.faixas` e `usuario.papeis`.
- **Visões:** são criadas em SQL pela migração `regras`. No TypeScript ficam como `.existing()`, e o Drizzle Kit não as gera.

## Migrações

As migrações ficam em `drizzle/`, uma pasta por migração. A ordem importa:

1. `*_base` (própria): extensão `btree_gist` e as funções `chave_texto` e `tocar_atualizado_em`, que as tabelas usam;
2. `*_tabelas` (gerada pelo Drizzle Kit a partir de `src/schema`);
3. `*_regras` (própria): por enquanto, só o gatilho de `atualizado_em` em `usuario`. Na fase 2 entram as restrições de exclusão, o histórico, os outros gatilhos, as visões e `uso_da_sala`.

Migração gerada não se edita à mão. Para mudar uma tabela, mude o schema e rode `pnpm db:gerar`.

## Decisões da prova de conceito

- **Drizzle 1.0:** o `drizzle()` não recebe mais o `schema`. As consultas relacionais usam `relations` (`drizzle({ client, relations: relacoes })`).
- **Better Auth:**
  - recebe o schema pelo adaptador, com os nomes em português mapeados em `fields`, e o id numérico vem do banco (`generateId: "serial"`);
  - roda com `validateSchema: false`, porque o modelo não tem colunas que não usamos: a imagem do usuário e os tokens de OAuth da conta. Os fluxos que usamos (cadastro, entrada pelo login e sessão) são garantidos pelo teste `test/autenticacao.test.ts`.
- **`usuario.login_exibicao`:** o plugin de nome de usuário do Better Auth exige essa coluna (`displayUsername`), com o login como a pessoa digitou.
