# @aloca/banco

Schema do Drizzle, migrações e acesso ao banco (PostgreSQL 18). O modelo de referência é o `05-banco` do repositório `modelagem-aloca`.

## Situação

**Fase 3 (testes de regra de negócio), 15/11/2026.**
- **Paridade:** as migrações criam o mesmo banco que o `03-esquema.sql` da modelagem, e o teste `test/paridade.test.ts` prova isso a cada execução.
- **Regras:** os 47 testes de regra de negócio do 05-banco rodam aqui, em `test/regras/`.
- **Schema:** as 38 tabelas do modelo e as 3 do Better Auth (`sessao`, `conta` e `verificacao`), com os 17 tipos enumerados, as 64 chaves estrangeiras do modelo, os `check`, os índices e as colunas calculadas.
- **Migrações próprias:**
  - restrições de exclusão;
  - histórico com os gatilhos;
  - as 5 visões e `uso_da_sala`;
  - a carga inicial (turnos e configuração).
- **Relações:** prontas para as consultas relacionais (`db.query`).
- **Próximo passo (fase 4):** a camada de acesso a dados, com `comAutor`, as consultas das visões e de `uso_da_sala`, e a validação.

## Comandos

Na raiz do repositório:

| Comando | O que faz |
|---|---|
| `pnpm db:subir` / `pnpm db:descer` | Sobe e para o PostgreSQL 18 do `docker-compose.yml` |
| `pnpm db:gerar --name nome` | Gera a migração a partir do schema (`drizzle-kit generate`) |
| `pnpm db:gerar:sql --name nome` | Cria uma migração SQL vazia, para o que o Drizzle não descreve |
| `pnpm db:migrar` | Aplica as migrações no banco do `DATABASE_URL` |
| `pnpm db:conferir` | Confere se as migrações e os snapshots estão coerentes (`drizzle-kit check`) |
| `pnpm db:estudio` | Abre o Drizzle Studio |
| `pnpm test:banco` | Testes do banco no PGlite (PostgreSQL 18 embutido, sem Docker), com a paridade com o modelo |

Copie `.env.example` para `.env` antes de usar o banco local.

**No CI** (`.github/workflows/banco.yml`), a cada PR:
- `pnpm db:conferir`;
- `pnpm db:gerar`, que não pode criar migração nova: mudança no schema sem migração reprova;
- `pnpm test:banco`.

**Quem migrou o banco local antes da fase 2:** as migrações `tabelas` e `regras` foram refeitas. Apague o volume e migre de novo:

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
- **Restrições:** chaves estrangeiras, `unique`, `check` e índices têm o nome que o PostgreSQL daria ao `03-esquema.sql`, como `vistoria_check2` e `faixa_horario_turno_id_idx`. Assim, o teste de paridade compara os dois bancos sem diferença de nome.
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
3. `*_regras` (própria): o que o Drizzle não descreve, com o texto copiado do `03-esquema.sql`:
   - as 3 restrições de exclusão;
   - `registrar_historico` e o laço que cria os gatilhos de histórico e de `atualizado_em`;
   - as 5 visões e `uso_da_sala`;
4. `*_carga_inicial` (própria): os três turnos e a linha da configuração. São dados sem os quais o sistema não funciona, por isso valem em qualquer ambiente. Os dados de demonstração ficam na semente (fase 6).

**Regras para mudar:**
- **Migração gerada** não se edita à mão. Para mudar uma tabela, mude o schema e rode `pnpm db:gerar`.
- **Migração já aceita na `main`** não muda mais: a correção vai numa migração nova. Até o merge, as migrações da branch ainda podem ser refeitas, como nas fases 1 e 2.
- **Mudança de propósito no banco:** atualize também `test/referencia/03-esquema.sql` e o modelo na modelagem (`05-banco`), no mesmo PR. O teste de paridade reprova enquanto os dois não baterem. É isso que mantém o modelo do TCC igual ao banco de verdade.

## Testes

- **`regras/`:** os 47 testes de regra de negócio, um arquivo por área, na ordem do modelo:

  | Arquivo | Testes | O que confere |
  |---|---|---|
  | `tempo.test.ts` | 3 | Semestres |
  | `academica.test.ts` | 5 | Turmas, disciplinas fora da sala e quantidade de alunos |
  | `campus.test.ts` | 8 | Salas, blocos, capacidade, defeitos e indisponibilidades |
  | `alocacao.test.ts` | 5 | Vigência da sala de cada aula, trava das salas e configuração |
  | `reservas.test.ts` | 6 | Um uso por faixa, cópias da reserva nas faixas e cancelamento |
  | `eventualidades.test.ts` | 4 | Uma ativa por ocorrência, desfazer e colunas de cada tipo |
  | `agenda.test.ts` | 8 | O que `uso_da_sala` devolve em cada situação |
  | `acesso.test.ts` | 8 | Histórico com autor e usuários |

  - **Nome dos testes:** cada um traz a regra que confere, como RN31 ou decisão 16.
  - **Dados de exemplo:** os dados e os ids ficam em `regras/exemplo.ts`. São os mesmos dos testes da modelagem, tirados do protótipo.
  - **Independência:** cada teste roda numa transação desfeita no fim (`usarBancoDeExemplo`). Por isso começa sempre dos mesmos dados e não depende da ordem dos outros.
  - **Prova:** quebrar uma regra nas migrações faz falhar o teste dela. Isso foi conferido em seis regras na fase 3.
- **`paridade.test.ts`:** sobe um banco com `test/referencia/03-esquema.sql` e outro com as migrações, e compara o catálogo do PostgreSQL dos dois, parte por parte:
  - colunas, restrições, índices e sequências;
  - enums, funções, visões, gatilhos e extensões;
  - os dados fixos.

  Só as tabelas do Better Auth ficam de fora.
- **`migracoes.test.ts`:** o essencial de cada migração própria.
- **`schema.test.ts`:** o schema TS igual ao banco, mais as consultas relacionais.
- **`autenticacao.test.ts`:** os fluxos do Better Auth.
- **Autor das gravações:** o gatilho de histórico recusa qualquer gravação sem `app.usuario_id`. Nos testes, `criarAutor` cria o primeiro usuário como autor da própria inclusão, e `definirAutor` troca o autor. Na aplicação, quem faz isso é o `comAutor` (fase 4).
- **Motivo da recusa:** `recusa(gravacao, trecho)` confere que o banco recusou pelo motivo certo.
  - **Nome de restrição:** é procurado entre aspas, para `vistoria_check` não casar com `vistoria_check2`.
  - **Comando SQL dentro de uma transação:** use `recusaComando`. Ele desfaz só o comando recusado, e o teste pode seguir.

## Decisões da prova de conceito

- **Drizzle 1.0:** o `drizzle()` não recebe mais o `schema`. As consultas relacionais usam `relations` (`drizzle({ client, relations: relacoes })`).
- **Better Auth:**
  - recebe o schema pelo adaptador, com os nomes em português mapeados em `fields`, e o id numérico vem do banco (`generateId: "serial"`);
  - roda com `validateSchema: false`, porque o modelo não tem colunas que não usamos: a imagem do usuário e os tokens de OAuth da conta. Os fluxos que usamos (cadastro, entrada pelo login e sessão) são garantidos pelo teste `test/autenticacao.test.ts`.
- **`usuario.login_exibicao`:** o plugin de nome de usuário do Better Auth exige essa coluna (`displayUsername`), com o login como a pessoa digitou.
