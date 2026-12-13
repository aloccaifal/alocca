<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo.svg">
  <img src="public/brand/logo-light.svg" alt="Alocca" width="360">
</picture>

**Sistema de Salas do DAA do IFAL Campus Maceió**

Mapeamento, alocação, reserva e consulta de salas em um só lugar.

![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle-ORM-C5F74F?logo=drizzle&logoColor=black)
![Node.js 24](https://img.shields.io/badge/Node.js-24-5FA04E?logo=node.js&logoColor=white)

[Funcionalidades](#funcionalidades) · [Arquitetura](#arquitetura) · [Início rápido](#início-rápido) · [Banco de dados](#banco-de-dados) · [Testes](#testes) · [Implantação](#implantação)

</div>

---

O Alocca substitui os formulários em papel, as planilhas e os documentos montados a cada semestre pelo Departamento de Apoio ao Aluno (DAA) para distribuir as turmas pelas salas do campus, em que turmas do técnico e do superior dividem as mesmas salas. A equipe importa o horário oficial em PDF, aloca cada turma em uma sala, acompanha as pendências, registra reservas e eventualidades, consulta as salas livres e gera o mapa de salas e as placas das portas em PDF.

## Funcionalidades

| Área | O que faz |
|---|---|
| **Início** | Resumo do semestre, indicadores, passos da preparação e pendências |
| **Alocação** | Pendências, turmas e suas aulas, encaixes (contraturno, reoferta, conflito de horário) e usos fixos das salas |
| **Salas** | Agenda acadêmica, busca de salas livres, reservas com anexo e exceções, mapa de salas com versões e placas, uso e aproveitamento |
| **Preparação** | Importação do horário oficial em PDF, vistoria das salas, cadastros (blocos, salas, cursos, faixas de horário) e preparação do semestre |
| **Administração** | Usuários, papéis com permissões por área e histórico de alterações com autor. Quem esquece a senha recebe uma nova do administrador, porque o sistema não envia e-mail. O segundo fator de autenticação ainda não foi implementado |

Os cadastros, as reservas e as vistorias também entram por planilha, com modelos para baixar no próprio sistema.

## Arquitetura

O app é um monorepo **pnpm**: o Next.js serve as telas e o servidor, e as regras ficam em pacotes separados.

```
app/  →  lib/  →  packages/services  →  packages/database
          ↑              ↑
   components/    packages/contracts (Zod)      packages/documents (PDF)
```

- As páginas e as ações de servidor chamam a camada de **serviços**, que aplica as regras de negócio, as permissões e grava cada alteração com o autor.
- Os **contratos** (Zod) validam a entrada e a saída de cada serviço e também alimentam os formulários.
- O banco tem gatilhos que registram o histórico de cada alteração e restrições de exclusão que recusam períodos sobrepostos, como dois usos da mesma sala no mesmo intervalo.

**Tecnologias:** TypeScript 5, Node.js 24, Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, React Hook Form, Zod, PostgreSQL 18, Drizzle ORM, Better Auth, date-fns, pdf.js (leitura do horário), ExcelJS (planilhas), Gotenberg (PDF), Vitest, PGlite e Docker Compose.

## Início rápido

### Requisitos

- [Node.js 24](https://nodejs.org/) (LTS), a versão do CI
- [pnpm 11](https://pnpm.io/): `npm install -g pnpm`
- [Docker](https://www.docker.com/) para o banco local e o gerador de PDF

### Passo a passo

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Crie o `.env` a partir do exemplo. No PowerShell, use `Copy-Item .env.example .env`.

   ```bash
   cp .env.example .env
   ```

3. Preencha no `.env`:
   - `BETTER_AUTH_SECRET` com o resultado de `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`;
   - `ADMIN_SENHA` com a senha do administrador inicial (pelo menos 8 caracteres).
4. Suba o banco, aplique as migrações e crie o administrador:

   ```bash
   pnpm db:subir
   pnpm db:migrar
   pnpm db:seed
   ```

   A semente de referência cria o usuário `admin` (`admin@ifal.edu.br`), os papéis e as faixas de horário padrão.

5. Rode o app:

   ```bash
   pnpm dev
   ```

   Abra http://localhost:3000, entre com `admin` e a senha do `.env` e troque a senha no **Perfil**. Depois, cadastre o resto da equipe em **Administração > Usuários e papéis**.

Para gerar os PDFs do mapa, das placas e do formulário de vistoria, suba também o Gotenberg com `pnpm pdf:subir`.

### Dados de exemplo

Só em desenvolvimento, grave os dados do protótipo: salas, turmas, aulas, reservas e usuários de exemplo. A senha dos usuários de exemplo aparece uma vez só.

```bash
pnpm db:semente:demonstracao
```

Para o teste de usabilidade, use `pnpm db:semente:teste` num banco novo, no lugar da demonstração. Ela grava o campus, o semestre 2027.1, os cursos e os logins do teste, e as turmas entram pela importação do PDF. Os detalhes estão em [`implantacao/README.md`](implantacao/README.md).

## Banco de dados

O banco de desenvolvimento roda no Docker com a mesma imagem da implantação (`postgres:18`), em `localhost:5432`. O banco, o usuário e a senha são `aloca`.

| Comando | O que faz |
|---|---|
| `pnpm db:subir` | Sobe o banco. Os dados ficam no volume do Docker |
| `pnpm db:descer` | Para o banco e o gerador de PDF sem apagar os dados |
| `pnpm db:migrar` | Aplica as migrações novas, por exemplo depois de um `git pull` |
| `pnpm db:estudio` | Abre o Drizzle Studio para ver as tabelas no navegador |
| `pnpm pdf:subir` | Sobe o Gotenberg na porta 3001 |

<details>
<summary><strong>Mudar o schema</strong></summary>

O schema do Drizzle é a fonte de verdade. As tabelas ficam em `packages/database/src/schema`, um arquivo por área.

1. Mude o schema no arquivo da área.
2. Gere a migração e confira o SQL na pasta nova de `packages/database/drizzle`:

   ```bash
   pnpm db:gerar --name o_que_mudou
   ```

3. Aplique no banco local com `pnpm db:migrar`.
4. Atualize o modelo em `packages/database/test/reference/03-esquema.sql` e no `05-banco` do repositório da modelagem. O teste de paridade reprova enquanto os dois não baterem.
5. Rode `pnpm test:banco` e faça o commit junto com a pasta da migração.

Quando o Drizzle não descreve a mudança (gatilho, função, visão ou restrição de exclusão), crie uma migração SQL vazia e escreva o SQL nela:

```bash
pnpm db:gerar:sql --name o_que_mudou
```

> [!WARNING]
> Migração gerada não se edita à mão, e migração que já está na `main` não muda mais. Para corrigir, crie outra migração.

</details>

<details>
<summary><strong>Recomeçar do zero</strong></summary>

Apaga o banco local e cria tudo de novo. É preciso fazer isso quando uma migração que você já aplicou foi refeita na branch, porque o `pnpm db:migrar` não desfaz a versão antiga.

```bash
docker compose down -v
pnpm db:subir
pnpm db:migrar
```

</details>

<details>
<summary><strong>Se der erro</strong></summary>

- **`pnpm db:subir` falha:** o Docker precisa estar aberto.
- **Porta 5432 ocupada:** outro PostgreSQL está rodando na máquina. Pare esse outro ou troque a porta em `docker-compose.yml` e em `DATABASE_URL`, no `.env`.
- **"Alteração em … sem usuário: informe app.usuario_id":** o gatilho de histórico exige o autor de cada gravação. Grave pelo `comAutor` ou, num teste, use `criarAutor` e `definirAutor` de `packages/database/test/support.ts`.
- **Erro 500 depois de um `git pull`:** rode `pnpm db:migrar` e veja os logs com `docker logs aloca-banco`.

</details>

Como usar o banco no código (ler, gravar com autor, validar e traduzir as recusas): [`packages/database/README.md`](packages/database/README.md#acesso-a-dados).

## Testes

Os testes ficam ao lado do código que testam. Os do banco e dos serviços rodam no **PGlite**, um PostgreSQL 18 embutido, com as migrações reais e sem precisar do Docker.

| Comando | O que roda |
|---|---|
| `pnpm test` | Vitest em modo de observação: telas (jsdom), banco, serviços e contratos |
| `pnpm exec vitest run` | Os mesmos testes, uma vez |
| `pnpm test:banco` | Só o banco, inclusive a paridade com o modelo |
| `pnpm test:servicos` | Contratos, documentos e serviços, com a semente de demonstração |
| `pnpm test:banco:postgres` | Concorrência no PostgreSQL do Docker, como duas gravações na mesma sala. Precisa do `pnpm db:subir` |
| `pnpm test:pdf` | Os PDFs de verdade, pelo Gotenberg. Precisa do `pnpm pdf:subir` |
| `pnpm db:conferir` | Coerência das migrações (`drizzle-kit check`) |

Sem o Docker de pé, os testes de `test:banco:postgres` e `test:pdf` são pulados em vez de falhar. Os de PostgreSQL criam um banco temporário e o apagam no fim, sem tocar no banco `aloca`.

### Integração contínua

| Workflow | Quando roda | O que confere |
|---|---|---|
| [`database.yml`](.github/workflows/database.yml) | Push e PR na `main` e na `dev` | Migrações coerentes, schema sem migração pendente, `test:banco`, `test:servicos` e os testes das telas e do servidor |
| [`implantacao.yml`](.github/workflows/implantacao.yml) | Push e PR na `main` e na `dev` | Constrói as imagens, sobe o compose da implantação, confere o app pelo proxy, a semente e a cópia de segurança |

## Implantação

Num servidor com Docker, o `implantacao/docker-compose.yml` sobe o app, o banco, o gerador de PDF e um proxy Caddy com HTTPS. O banco e o Gotenberg não ficam expostos. O passo a passo, a atualização e a cópia de segurança estão em [`implantacao/README.md`](implantacao/README.md).

## Estrutura do projeto

| Pasta ou arquivo | Conteúdo |
|---|---|
| `app/` | Rotas do Next.js: `(public)` para a entrada e `(private)` para as telas, além das rotas de API |
| `components/` | Telas, uma pasta por módulo, com a lógica (`*-logic.ts`), os tipos e as constantes (`*-data.ts`) e os testes ao lado |
| `components/shared/` | Controles reaproveitados pelos módulos (`section-card`, `notice`, `pagination`…) |
| `components/layout/` | Casca do app: sidebar, cabeçalho, navegação e marca |
| `components/ui/` | Primitivas do shadcn/ui |
| `lib/` | Leitura dos dados (`dados.ts`) e ações de servidor (`actions.ts`) de cada tela, além da autenticação e da sessão |
| `lib/official-schedule/` | Leitura do PDF do horário oficial |
| `packages/services/` | Regras de negócio por área, permissões e gravações com autor |
| `packages/database/` | Schema, migrações, sementes e testes do banco ([README](packages/database/README.md)) |
| `packages/contracts/` | Esquemas Zod de entrada e saída dos serviços |
| `packages/documents/` | HTML e PDF do mapa, das placas e do formulário de vistoria ([README](packages/documents/README.md)) |
| `implantacao/`, `Dockerfile` | Compose, proxy, imagem e cópia de segurança da produção ([README](implantacao/README.md)) |
| `docker-compose.yml` | Banco de desenvolvimento e gerador de PDF (Gotenberg) |
| `.env.example` | Variáveis de ambiente, com explicação |
| `arquivos/` | Anexos das reservas em desenvolvimento, quando `ALOCA_ARQUIVOS` está vazia. Fica fora do git |