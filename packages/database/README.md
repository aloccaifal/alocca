# @aloca/database

Schema do Drizzle, migrações e acesso ao banco (PostgreSQL 18). O modelo de referência é o `05-banco` do repositório `modelagem-aloca`.

## Situação

**Fase 6 (sementes), 19/11/2026.**
- **Sementes:** além da referência, o banco local pode receber os dados de exemplo do protótipo (seção [Sementes](#sementes)).
- **Usuários:** o sistema já tem usuários de verdade (seção [Autenticação](#autenticação)).
- **Telas:** continuam com os dados de exemplo até a fase 7.
- **Segundo fator (RNF016):** ficou para versões futuras.
- **Paridade:** as migrações criam o mesmo banco que o `03-esquema.sql` da modelagem, e o teste `test/parity.test.ts` prova isso a cada execução.
- **Regras:** os 47 testes de regra de negócio do 05-banco rodam aqui, em `test/rules/`.
- **Schema:** as 39 tabelas do modelo e as 3 do Better Auth (`sessao`, `conta` e `verificacao`), com os 17 tipos enumerados, as 66 chaves estrangeiras do modelo, os `check`, os índices e as colunas calculadas.
- **Migrações próprias:**
  - restrições de exclusão;
  - histórico com os gatilhos;
  - as 5 visões e `uso_da_sala`;
  - a carga inicial (turnos e configuração).
- **Relações:** prontas para as consultas relacionais (`db.query`).
- **Acesso a dados:** cliente, gravação com autor, travas, consultas, tradução das recusas e validação (seção [Acesso a dados](#acesso-a-dados)).
- **Próximo passo (fase 7):** ligar as telas ao banco, área por área.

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
| `pnpm db:seed` | Cria o administrador inicial (`admin`, senha de `ADMIN_SENHA`) num banco sem usuários e inclui os papéis e as faixas de horário padrão que faltam. Serve para qualquer ambiente |
| `pnpm db:semente:demonstracao` | Grava os dados de exemplo do protótipo. Só em desenvolvimento, num banco sem semestres |
| `pnpm test:banco` | Testes do banco no PGlite (PostgreSQL 18 embutido, sem Docker), com a paridade com o modelo |
| `pnpm test:banco:postgres` | Testes no PostgreSQL do Docker: a disputa entre duas gravações e o cliente do app. Pulados se o banco não estiver de pé |

Copie `.env.example` para `.env` antes de usar o banco local.

**No CI** (`.github/workflows/database.yml`), a cada PR:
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
| `src/schema/time.ts` | Área 1: semestre, ano letivo do técnico, dia sem aula, turno, faixa de horário |
| `src/schema/academic.ts` | Área 2: curso, disciplina, docente, turma, versão do horário, aula |
| `src/schema/campus.ts` | Área 3: bloco, sala, indisponibilidade, itens de vistoria, vistoria |
| `src/schema/allocation.ts` | Área 4: alocação, uso fixo, destinação, configuração |
| `src/schema/bookings.ts` | Área 5: reserva recorrente, reserva, faixas da reserva |
| `src/schema/eventualities.ts` | Área 6: eventualidade, ocorrências, faixas de destino |
| `src/schema/access.ts` | Área 7: versão do mapa, usuário, papel, permissão, histórico e as tabelas do Better Auth |
| `src/schema/views.ts` | As 5 visões, só declaradas (`.existing()`) para consulta com tipos |
| `src/schema/common.ts` | Colunas repetidas: `id`, `criado_em`, `atualizado_em` |
| `src/relations.ts` | Relações do Drizzle 1.0 para `db.query` |
| `src/client.ts` | O banco do app (`banco()`), só no servidor |
| `src/transaction.ts` | `comAutor`, `travarSalas` e `conferirConflito` |
| `src/queries.ts` | Consultas das visões e de `uso_da_sala` |
| `src/errors.ts` | Tradução das recusas do banco (`traduzirRecusa`) |
| `src/validation.ts` | Esquemas Zod de cada tabela, em `@aloca/database/validation` |
| `src/types.ts` | `Executor`, `Transacao` e `Data` |

Cada tabela exporta dois tipos: o da linha lida (`Semestre`) e o da inclusão (`NovoSemestre`).

## Acesso a dados

O pacote tem três entradas:

| Entrada | O que tem | Onde pode ser usada |
|---|---|---|
| `@aloca/database` | O banco, a gravação com autor, as consultas e a tradução das recusas | Só no servidor. O `server-only` faz o build recusar a importação num componente de cliente |
| `@aloca/database/validation` | Os esquemas Zod e o `z` com mensagens em português | Servidor e formulários das telas |
| `@aloca/database/schema` | As tabelas e os tipos | Servidor e tipos nas telas |

### Ler

```ts
import { banco, capacidadeDasSalas, schema, usosDaSala } from "@aloca/database"

const salas = await banco().query.sala.findMany({ with: { bloco: true } })
const capacidades = await capacidadeDasSalas(banco(), [1, 2])
const usos = await usosDaSala(banco(), salaId, "2026-04-27", "2026-05-01")
```

- **`banco()`:** cria o pool na primeira chamada, pelo `DATABASE_URL`, e devolve sempre o mesmo. As conexões usam o fuso `America/Maceio`.
- **Datas:**
  - `date` chega como texto `aaaa-mm-dd`, sem fuso;
  - `timestamptz` chega como `Date`.
- **Consultas prontas:** `capacidadeDasSalas` (RN09, RN10), `defeitosDasSalas` (RN13), `quantidadeConsideradaDasAulas` e `quantidadeConsideradaDasTurmas` (RN15, RN16), `aulasForaDaSala` (RN32) e `usosDaSala` (RN52).

### Gravar

Toda gravação passa por `comAutor`, porque o gatilho de histórico recusa a gravação sem autor (RNF013). Quando a gravação põe uso numa sala, ela trava as salas e confere o conflito antes de gravar (RN31, RNF012):

```ts
import { banco, comAutor, conferirConflito, schema, travarSalas } from "@aloca/database"

await comAutor(banco(), usuarioId, async (tx) => {
  await travarSalas(tx, [salaId])
  await conferirConflito(tx, { salaId, data, faixaIds })
  await tx.insert(schema.reserva).values(dados)
})
```

- **`comAutor(db, usuarioId, gravar, { detalhe })`:**
  - abre a transação e informa o autor, que vale só dentro dela;
  - se `gravar` lançar erro, nada fica gravado.
- **`travarSalas(tx, ids)`:**
  - trava as salas até o fim da transação, sempre em ordem de id, para duas gravações não se esperarem uma à outra;
  - lança `SalaInexistente` se faltar alguma.
- **`conferirConflito(tx, { salaId, data, faixaIds, ignorar })`:**
  - lança `ConflitoDeUso` com os usos que impedem a gravação;
  - `ignorar` tira da conta os usos do próprio registro que está sendo alterado.
- **Por que travar:** `test/postgres/concurrency.test.ts` mostra os dois casos. Sem a trava, duas gravações ao mesmo tempo põem dois usos na mesma sala e faixa. Com a trava, a segunda espera a primeira e acusa o conflito.

### Validar

```ts
import { validacao } from "@aloca/database/validation"

const formulario = validacao.sala.inclusao.pick({ blocoId: true, codigo: true, andar: true, tipo: true })
const dados = formulario.parse(entrada) // o código da sala sai em maiúsculas
```

- **De onde vêm os esquemas:** do schema do Drizzle (`drizzle-orm/zod`). Os campos, os tipos e os valores dos enums vêm de lá. Por cima, cada campo ganha as regras que o banco também confere, com mensagem em português.
- **Escolha dos campos:** cada formulário escolhe os seus campos com `.pick()`.
- **Regras entre campos** (o fim depois do início, as colunas de cada tipo de eventualidade) ficam no banco e voltam pela tradução das recusas.
- **Importação:** use `createInsertSchema` importado direto de `drizzle-orm/zod`. Pelo `createSchemaFactory({ zodInstance })`, os enums perdem o tipo e viram `string`.

### Traduzir as recusas

```ts
import { traduzirRecusa } from "@aloca/database"

try {
  await comAutor(banco(), usuarioId, (tx) => tx.insert(schema.sala).values(dados))
} catch (erro) {
  const recusa = traduzirRecusa(erro)
  if (recusa) return { erro: recusa.mensagem } // "Já existe uma sala com esse código." (RN06)
  throw erro
}
```

- **O mapa:** `MOTIVOS` traduz pelo nome da restrição. Nas chaves estrangeiras, a mensagem diz onde o registro ainda é usado, como "ainda é usado em reservas". A do bloco tem mensagem própria, da RN08.
- **O que não é recusa de regra:** devolve `null`, como uma falha de conexão. Nesse caso, deixe o erro seguir.
- **Restrição nova:** precisa de tradução. O teste `errors.test.ts` reprova enquanto ela não estiver em `MOTIVOS`.
- **Restrição com `on delete restrict`:** o PostgreSQL usa o código `23001`, e não o `23503` das outras chaves estrangeiras. A tradução trata os dois.

## Autenticação

Entrada `@aloca/database/auth`, só no servidor.

- **`criarAutenticacao(db, { segredo, url, plugins })`:** o Better Auth sobre as tabelas do modelo (B15).
  - Entra por login ou e-mail, e senha.
  - A sessão fica no banco, na tabela `sessao`, sem o IP e o navegador que o Better Auth guarda por padrão (RNF015). A migração `sessao_sem_ip` tirou as duas colunas.
  - O cadastro aberto está desligado (`disableSignUp`).
  - O usuário inativo é recusado na criação da sessão, com a mensagem do protótipo (RN46).
  - O app cria a instância em `lib/auth.ts`, com o `nextCookies()` como último plugin.
- **Usuários (`users.ts`).** Toda inclusão e alteração passa pelo `comAutor`, porque o histórico exige o autor (RNF013):
  - `incluirUsuario(db, autorId, dados)` grava `usuario` e `conta`, com a senha no formato do Better Auth (scrypt), e os papéis. Confere o login (3 a 30 caracteres: letras sem acento, números, ponto e sublinhado), a senha (8 ou mais) e o e-mail antes de ir ao banco;
  - `desativarUsuario` encerra as sessões do usuário. Recusa desativar o último usuário ativo que pode alterar a Administração;
  - `reativarUsuario` e `redefinirSenha`. Na redefinição, a Administração escolhe a senha nova, e as sessões do usuário caem;
  - a troca da própria senha é pelo Better Auth (`changePassword`), no Perfil.
- **Permissões:**
  - `permissoesDoUsuario(db, id)` dá o nível de cada área: o maior entre os papéis do usuário;
  - `pode(permissoes, area, "consultar")` confere o acesso;
  - `papeisDoUsuario` dá os nomes dos papéis.
- **Administrador inicial:** criado pela semente de referência (`pnpm db:seed`), com o login `admin`, o e-mail `admin@ifal.edu.br` e a senha de `ADMIN_SENHA`, do `.env`.
  - Sem `ADMIN_SENHA`, a semente recusa e não cria nada.
  - Cria o papel Administrador, com consultar e alterar em todas as áreas.
  - Grava o próprio administrador como autor da inclusão: o id é reservado antes, para o histórico já ter quem gravou.
  - Só funciona com o banco sem usuários.

**No app:**

| Arquivo | O que faz |
|---|---|
| `lib/auth.ts` | `autenticacao()`, criada na primeira chamada, para o build não exigir o banco |
| `app/api/auth/[...all]/route.ts` | A rota do Better Auth |
| `lib/auth-client.ts` | O Better Auth no navegador: entrar, sair e trocar a senha |
| `lib/session.ts` | `usuarioAtual()` e `permissoesAtuais()`, a conferência de verdade, com o banco. Sem sessão válida, vai para o login |
| `proxy.ts` | Conferência rápida, só pelo cookie: quem não tem sessão vai para o login, com `?de=` para voltar à página pedida |

- **Cache Components:** com ele ligado no Next 16, ler a sessão fora de um `<Suspense>` quebra o build. Por isso o cabeçalho com o usuário, a saudação do início e os dados do perfil ficam dentro de um `<Suspense>` e chegam depois do resto da página.
- **O proxy não tira do login quem tem cookie.** Com um cookie vencido, isso daria um laço entre o login e a página.

## Sementes

| Semente | Comando | Onde roda | O que grava |
|---|---|---|---|
| Referência (`src/seeds/production.ts`) | `pnpm db:seed` | Qualquer ambiente, inclusive a implantação | O administrador inicial (num banco sem usuários), os papéis "alocação", "mapeamento" e "Administrador" (este com tudo liberado) e as faixas de horário padrão da instituição. Só inclui o que falta |
| Demonstração (`src/seeds/demo.ts`) | `pnpm db:semente:demonstracao` | Só desenvolvimento, num banco sem semestres | Os dados de exemplo do protótipo: semestres, salas, vistorias, cursos, turmas, aulas, alocações, usos fixos, destinações, eventualidades, reservas, usuários e versões |

**Regras**
- **Ordem:** as três sementes rodam antes a de referência, que cria o administrador inicial se o banco não tem usuários (com a senha de `ADMIN_SENHA`).
- **Autor:** o autor das sementes é o usuário ativo mais antigo que pode alterar a Administração. Se não houver nenhum, a semente recusa; reative um deles antes.
- **Senha dos usuários de exemplo:** a demonstração gera essa senha e a mostra uma vez só.
- **Origem dos dados:** a demonstração lê `seeds/prototype-data.json`, exportado do `prototipo-real/dados.js` (documentos do TCC), com as grades já calculadas. A semente só lê o JSON e não executa o código do protótipo. Quando o protótipo mudar, exporte de novo, na pasta `prototipo-real`; não edite o JSON à mão:

  ```bash
  node exportar-dados.mjs <aloca>/packages/database/seeds/prototype-data.json
  ```
- **Regras reais:** tudo é gravado pelo `comAutor`, e as reservas passam pela trava das salas e pela conferência de conflito. As eventualidades vão antes das reservas, porque uma reserva pode usar a sala que uma turma fora deixou livre.
- **Teste:** `test/seeds/demo.test.ts` confere que `uso_da_sala` devolve a agenda do protótipo em todas as salas, em 9 datas.

**Para recomeçar com os dados de exemplo:**

```bash
docker compose down -v
```
```bash
pnpm db:subir
```
```bash
pnpm db:migrar
```
```bash
pnpm db:seed
```
```bash
pnpm db:semente:demonstracao
```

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
- **Mudança de propósito no banco:** atualize também `test/reference/03-esquema.sql` e o modelo na modelagem (`05-banco`), no mesmo PR. O teste de paridade reprova enquanto os dois não baterem. É isso que mantém o modelo do TCC igual ao banco de verdade.

## Testes

- **`rules/`:** os 47 testes de regra de negócio, um arquivo por área, na ordem do modelo:

  | Arquivo | Testes | O que confere |
  |---|---|---|
  | `time.test.ts` | 3 | Semestres |
  | `academic.test.ts` | 5 | Turmas, disciplinas fora da sala e quantidade de alunos |
  | `campus.test.ts` | 8 | Salas, blocos, capacidade, defeitos e indisponibilidades |
  | `allocation.test.ts` | 5 | Vigência da sala de cada aula, trava das salas e configuração |
  | `bookings.test.ts` | 6 | Um uso por faixa, cópias da reserva nas faixas e cancelamento |
  | `eventualities.test.ts` | 4 | Uma ativa por ocorrência, desfazer e colunas de cada tipo |
  | `agenda.test.ts` | 8 | O que `uso_da_sala` devolve em cada situação |
  | `access.test.ts` | 8 | Histórico com autor e usuários |

  - **Nome dos testes:** cada um traz a regra que confere, como RN31 ou decisão 16.
  - **Dados de exemplo:** os dados e os ids ficam em `rules/example.ts`. São os mesmos dos testes da modelagem, tirados do protótipo.
  - **Independência:** cada teste roda numa transação desfeita no fim (`usarBancoDeExemplo`). Por isso começa sempre dos mesmos dados e não depende da ordem dos outros.
  - **Prova:** quebrar uma regra nas migrações faz falhar o teste dela. Isso foi conferido em seis regras na fase 3.
- **`data-access/`:** a camada de acesso a dados, no PGlite:
  - `comAutor`, as travas e a conferência de conflito;
  - as consultas;
  - a tradução de cada tipo de recusa e a cobrança de que toda restrição do banco tem tradução;
  - a validação, inclusive a volta completa: o que ela aceita, o banco grava.
- **`postgres/`** (`pnpm test:banco:postgres`): a disputa entre duas gravações, com e sem a trava, e o cliente do app (datas, fuso e pool único), num banco temporário do PostgreSQL do Docker.
- **`parity.test.ts`:** sobe um banco com `test/reference/03-esquema.sql` e outro com as migrações, e compara o catálogo do PostgreSQL dos dois, parte por parte:
  - colunas, restrições, índices e sequências;
  - enums, funções, visões, gatilhos e extensões;
  - os dados fixos.

  Só as tabelas do Better Auth ficam de fora.
- **`migrations.test.ts`:** o essencial de cada migração própria.
- **`schema.test.ts`:** o schema TS igual ao banco, mais as consultas relacionais.
- **`auth/`:** os fluxos do Better Auth (`sign-in.test.ts`) e os usuários (`users.test.ts`).
- **Autor das gravações:** o gatilho de histórico recusa qualquer gravação sem `app.usuario_id`. Nos testes, `criarAutor` cria o primeiro usuário como autor da própria inclusão, e `definirAutor` troca o autor. Na aplicação, quem faz isso é o `comAutor` (fase 4).
- **Motivo da recusa:** `recusa(gravacao, trecho)` confere que o banco recusou pelo motivo certo.
  - **Nome de restrição:** é procurado entre aspas, para `vistoria_check` não casar com `vistoria_check2`.
  - **Comando SQL dentro de uma transação:** use `recusaComando`. Ele desfaz só o comando recusado, e o teste pode seguir.

## Decisões da prova de conceito

- **Drizzle 1.0:** o `drizzle()` não recebe mais o `schema`. As consultas relacionais usam `relations` (`drizzle({ client, relations: relacoes })`).
- **Better Auth:**
  - recebe o schema pelo adaptador, com os nomes em português mapeados em `fields`, e o id numérico vem do banco (`generateId: "serial"`);
  - roda com `validateSchema: false`, porque o modelo não tem colunas que não usamos: a imagem do usuário e os tokens de OAuth da conta. Os fluxos que usamos (cadastro, entrada pelo login e sessão) são garantidos pelo teste `test/auth/sign-in.test.ts`.
- **`usuario.login_exibicao`:** o plugin de nome de usuário do Better Auth exige essa coluna (`displayUsername`), com o login como a pessoa digitou.
