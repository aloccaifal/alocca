# Alocca

Sistema de Salas do D.A.A do IFAL Campus Maceió: mapeamento, alocação e reserva de salas.

Next.js 16 com as telas e o servidor no mesmo app, e o banco no pacote `packages/database` (PostgreSQL 18, Drizzle e Better Auth).

> **Situação:** a entrada no sistema e todas as telas leem e gravam no banco. Para entrar, o banco precisa estar de pé e ter um usuário (seção [Banco de dados](#banco-de-dados), passo a passo da primeira vez). O sistema não envia e-mail: quem esquece a senha recebe uma nova do administrador, em Administração > Usuários e papéis.

## Requisitos

- **Node.js 24** (LTS), a versão do CI.
- **pnpm 11:**

  ```bash
  npm install -g pnpm
  ```

- **Docker Desktop**, para o banco local. Os testes do banco não precisam dele.

Depois de clonar:

```bash
pnpm install
```

## Rodar o app

Com o banco de pé (`pnpm db:subir`):

```bash
pnpm dev
```

Abra http://localhost:3000 e entre com o seu login ou e-mail. Na primeira vez, crie o administrador inicial (passo 4 da primeira vez do banco).

## Banco de dados

O banco de desenvolvimento roda no Docker, com a mesma imagem da implantação (`postgres:18`). Ele é descrito em `docker-compose.yml`.

### Primeira vez

1. Com o Docker Desktop aberto, crie o `.env` a partir do exemplo. No PowerShell, use `Copy-Item .env.example .env`.

   ```bash
   cp .env.example .env
   ```

   Depois, preencha o `BETTER_AUTH_SECRET` do `.env` com o resultado deste comando. Sem ele, a tela de entrada não funciona:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

2. Suba o banco:

   ```bash
   pnpm db:subir
   ```

3. Aplique as migrações:

   ```bash
   pnpm db:migrar
   ```

4. Defina a senha do administrador inicial em `ADMIN_SENHA`, no `.env`, e rode a semente de referência:

   ```bash
   pnpm db:seed
   ```

   Ela cria o usuário `admin` (`admin@ifal.edu.br`), os papéis e as faixas de horário padrão. Entre com `admin` e a senha do `.env`, e troque-a no Perfil (menu da conta, no canto de cima).

   Depois de entrar, o administrador cadastra o resto da equipe em Administração > Usuários e papéis, que grava no banco. Em desenvolvimento, cada pessoa da equipe cria o próprio administrador no seu banco local.

5. Opcional, só em desenvolvimento: grave os dados de exemplo do protótipo (salas, turmas, aulas, reservas e usuários de exemplo). A senha dos usuários de exemplo aparece uma vez só.

   ```bash
   pnpm db:semente:demonstracao
   ```

   Para o teste de usabilidade, a semente do teste grava só o que é fixo (campus, semestre 2027.1, cursos do horário de 2026 e os logins do teste), e as turmas entram pela importação do PDF. Ela roda num banco novo, no lugar da demonstração (ver `implantacao/README.md`):

   ```bash
   pnpm db:semente:teste
   ```

O banco fica em `localhost:5432` (banco, usuário e senha `aloca`), já com as tabelas, as regras, os três turnos e a configuração. Para ver as tabelas e os dados no navegador:

```bash
pnpm db:estudio
```

### No dia a dia

| Comando | O que faz |
|---|---|
| `pnpm db:subir` | Sobe o banco (os dados ficam guardados no volume do Docker) |
| `pnpm db:descer` | Para o banco e o gerador de PDF, sem apagar os dados |
| `pnpm pdf:subir` | Sobe o Gotenberg, que gera os PDFs do mapa, das placas e do formulário de vistoria (porta 3001) |
| `pnpm db:migrar` | Aplica as migrações novas, por exemplo depois de um `git pull` |
| `pnpm db:estudio` | Abre o Drizzle Studio |

### Mudar o banco

O schema do Drizzle é a fonte de verdade. As tabelas ficam em `packages/database/src/schema`, num arquivo por área.

1. **Mude o schema** no arquivo da área.
2. **Gere a migração:**

   ```bash
   pnpm db:gerar --name o_que_mudou
   ```

   Confira o SQL gerado na pasta nova de `packages/database/drizzle`. Migração gerada não se edita à mão.
3. **Aplique no banco local:**

   ```bash
   pnpm db:migrar
   ```

4. **Atualize o modelo:**
   - na cópia `packages/database/test/reference/03-esquema.sql`;
   - no `05-banco` do repositório da modelagem.

   O teste de paridade reprova enquanto o banco e o modelo não baterem.
5. **Rode os testes do banco** e faça o commit com a pasta da migração:

   ```bash
   pnpm test:banco
   ```

**Quando o Drizzle não descreve a mudança** (gatilho, função, visão ou restrição de exclusão), crie uma migração SQL vazia e escreva o SQL nela:

```bash
pnpm db:gerar:sql --name o_que_mudou
```

**Migração que já está na `main` não muda mais.** Para corrigir, crie outra migração.

### Recomeçar do zero

Apaga o banco local e os dados, e cria tudo de novo:

```bash
docker compose down -v
```
```bash
pnpm db:subir
```
```bash
pnpm db:migrar
```

É preciso fazer isso quando uma migração que você já aplicou foi refeita na branch, porque o `pnpm db:migrar` não desfaz a versão antiga.

### Se der erro

- **`pnpm db:subir` falha:** o Docker Desktop precisa estar aberto.
- **Porta 5432 ocupada:** outro PostgreSQL está rodando na máquina. Pare esse outro ou troque a porta em `docker-compose.yml` e em `DATABASE_URL`, no `.env`.
- **"Alteração em … sem usuário: informe app.usuario_id":** o gatilho de histórico exige o autor de cada gravação. Grave pelo `comAutor` (camada de acesso a dados, em construção) ou, num teste, use `criarAutor` e `definirAutor` de `packages/database/test/support.ts`.

## Implantação

Num servidor com Docker, o `implantacao/docker-compose.yml` sobe o app, o banco, o gerador de PDF e um proxy com HTTPS. O passo a passo, a atualização e a cópia de segurança estão em [`implantacao/README.md`](implantacao/README.md).

## Testes

| Comando | O que roda |
|---|---|
| `pnpm test` | Vitest em modo de observação: telas (jsdom), banco, serviços e contratos (Node) |
| `pnpm exec vitest run` | Os mesmos testes, uma vez |
| `pnpm test:banco` | Só os testes do banco, inclusive a paridade com o modelo |
| `pnpm test:banco:postgres` | Testes no PostgreSQL do Docker, como a disputa entre duas gravações na mesma sala. Precisa do `pnpm db:subir`; sem ele, os testes são pulados |
| `pnpm test:servicos` | Testes dos contratos, dos documentos e dos serviços, no PGlite com a semente de demonstração. O PDF é conferido pelo HTML que iria ao Gotenberg |
| `pnpm test:pdf` | Os documentos em PDF de verdade, pelo Gotenberg. Precisa do `pnpm pdf:subir`; sem ele, os testes são pulados |
| `pnpm db:conferir` | Coerência das migrações (`drizzle-kit check`) |
| `pnpm exec playwright test` | Playwright. Por enquanto, a pasta `tests/` tem só o exemplo que vem com ele |

Os testes do banco rodam no PGlite, um PostgreSQL 18 embutido, sem Docker. Eles criam bancos novos com as migrações reais. Os do `test:banco:postgres` criam um banco temporário no PostgreSQL do Docker e o apagam no fim, sem tocar no banco `aloca`.

Como usar o banco no código (ler, gravar com autor, validar e traduzir as recusas): [`packages/database/README.md`](packages/database/README.md#acesso-a-dados).

**No CI**, cada PR para a `main` roda:
- o Playwright (`.github/workflows/playwright.yml`);
- os testes do banco (`.github/workflows/database.yml`):
  - `pnpm db:conferir`;
  - a conferência de que o schema não tem migração pendente;
  - `pnpm test:banco`;
  - `pnpm test:servicos`.
- a implantação (`.github/workflows/implantacao.yml`): constrói as imagens, sobe o compose e confere o app pelo proxy.

## Onde está cada coisa

| Pasta ou arquivo | Conteúdo |
|---|---|
| `app/` | Rotas e páginas do Next.js |
| `components/` | Componentes das telas, um diretório por módulo (`agenda/`, `fits/`, `registry/`…), cada um com a lógica (`*-logic.ts`), os dados de exemplo (`*-data.ts`) e os testes ao lado do componente |
| `components/shared/` | Controles que vários módulos reaproveitam (`section-card`, `notice`, `pagination`…) |
| `components/layout/` | Casca do app: sidebar, cabeçalho, modelo de navegação, marca |
| `components/ui/` | Primitivas do shadcn, geradas por `npx shadcn add` |
| `packages/database/` | Schema, migrações, relações e testes do banco. Detalhes em [`packages/database/README.md`](packages/database/README.md) |
| `packages/services/` | Camada de serviços: regras de negócio por área, permissões e gravações com autor. As páginas e as ações de servidor chamam estas funções; as telas não importam o banco (a regra de lint recusa) |
| `packages/contracts/` | Esquemas Zod de entrada e saída de cada serviço, usados também pelos formulários |
| `packages/documents/` | HTML do mapa, das placas e do formulário de vistoria, a conversão em PDF pelo Gotenberg e as planilhas do mapa. Detalhes em [`packages/documents/README.md`](packages/documents/README.md) |
| `arquivos/` | Anexos das reservas em desenvolvimento (`ALOCA_ARQUIVOS` vazia). Fica fora do git |
| `tests/` | Testes do Playwright |
| `docker-compose.yml` | Banco de desenvolvimento e gerador de PDF (Gotenberg) |
| `Dockerfile`, `implantacao/` | Imagens e compose da implantação, com o passo a passo |
| `.env.example` | Variáveis de ambiente, com explicação |
