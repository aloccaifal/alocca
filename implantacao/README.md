# Implantação

O Alocca roda num servidor Linux com Docker, num `docker compose` só:

| Serviço | O que é | Exposto |
|---|---|---|
| `proxy` | Caddy: recebe o acesso, faz o HTTPS e repassa ao app | portas 80 e 443 |
| `app` | O Next em produção (`node server.js`), com os anexos no volume `arquivos` | não |
| `banco` | PostgreSQL 18, com os dados no volume `banco-dados` | não |
| `gotenberg` | Gera os PDFs do mapa, das placas e do formulário de vistoria | não |
| `migrar` | Roda e sai: aplica as migrações novas antes de o app subir | não |

As imagens saem do `Dockerfile` da raiz: `app` (só o que o servidor usa) e `ferramentas` (o repositório com as dependências, para as migrações e os scripts do banco).

## Requisitos do servidor

- Linux com Docker 24 ou mais novo e o plugin `docker compose`.
- 2 GB de RAM e 20 GB de disco livres. O build das imagens sozinho usa uns 8 GB; depois de pronto, `docker builder prune` devolve a maior parte.
- Para HTTPS automático: um domínio apontando para o servidor, com as portas 80 e 443 abertas para a internet. Sem isso, use a rede interna (abaixo).

## Primeira vez

1. Clone o repositório no servidor e entre na pasta.
2. Crie o `.env` da implantação e preencha:

   ```bash
   cp implantacao/.env.example implantacao/.env
   ```

   - `ALOCA_URL`: o endereço que as pessoas abrem, com `https://` (ou `http://` na rede interna). O login confere a origem por ele: se não bater, a entrada recusa.
   - `ALOCA_ENDERECO`: o domínio sem `https://`, para o HTTPS automático, ou `:80` na rede interna.
   - `BETTER_AUTH_SECRET`: gere com `openssl rand -base64 32`
     (ou `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
   - `POSTGRES_PASSWORD`: gere em hexadecimal, com `openssl rand -hex 32`. Só com 0-9 e a-f, a senha
     não tem caractere que precise de cuidado em nenhum lugar.

3. Construa e suba:

   ```bash
   docker compose -f implantacao/docker-compose.yml --env-file implantacao/.env up -d --build
   ```

   O `migrar` cria as tabelas; o app só sobe depois que ele termina sem erro.

4. Rode a semente de referência. Ela cria o administrador inicial (login `admin`, com a senha de `ADMIN_SENHA` do `implantacao/.env`), os papéis e as permissões de referência e as faixas de horário padrão:

   ```bash
   docker compose -f implantacao/docker-compose.yml --env-file implantacao/.env run --rm migrar \
     pnpm db:seed
   ```

5. Abra o `ALOCA_URL`, entre com `admin` e troque a senha no Perfil. O resto da equipe entra pelo administrador, em Administração > Usuários e papéis.

Para não repetir os dois `-f`/`--env-file`, crie um apelido na sessão:

```bash
alias aloca='docker compose -f implantacao/docker-compose.yml --env-file implantacao/.env'
```

Os exemplos abaixo usam esse apelido.

## Rede interna, sem domínio

Com `ALOCA_ENDERECO=:80` e `ALOCA_URL=http://<nome-ou-ip-do-servidor>`, o Caddy atende em HTTP. Se a TI do campus tem um proxy com certificado na frente, aponte-o para a porta 80 do servidor e use em `ALOCA_URL` o endereço `https://` que as pessoas abrem.

Fora do HTTPS, o navegador manda a senha e o cookie da sessão sem criptografia: use HTTP só em rede fechada, e por pouco tempo.

## Atualizar

```bash
git pull
aloca up -d --build
```

O `migrar` roda de novo e aplica só as migrações novas. Rode também a semente em toda atualização. Ela inclui os papéis e as faixas padrão que faltam, sem mudar os que existem, e regrava as permissões do Administrador com tudo liberado:

```bash
aloca run --rm migrar pnpm db:seed
```

Depois, `docker builder prune -f` libera o espaço do build.

## Cópia de segurança

O banco tem tudo, menos os anexos das reservas, que ficam no volume `arquivos`. O script grava os dois, com a data no nome:

```bash
implantacao/copia-de-seguranca.sh            # em implantacao/copias/
implantacao/copia-de-seguranca.sh /backup    # ou numa pasta escolhida
```

Ele usa o caminho completo do compose, sem depender do apelido nem da pasta atual. Para agendar, chame o script pelo caminho absoluto no `cron` (`crontab -e`), por exemplo todo dia às 2h:

```cron
0 2 * * * /opt/aloca/implantacao/copia-de-seguranca.sh /backup/aloca >> /var/log/aloca-copia.log 2>&1
```

Troque `/opt/aloca` pela pasta do repositório. O usuário do `cron` precisa poder rodar o `docker`. Guarde as cópias também fora do servidor.

### Restaurar

Num servidor novo, suba só o banco e espere ele ficar pronto (`--wait` espera a conferência de saúde dele). Restaure e, só se a restauração terminar sem erro, suba o resto:

```bash
aloca up -d --wait banco
aloca exec -T banco sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --exit-on-error' < aloca-AAAA-MM-DD.dump \
  && aloca up -d
```

Os anexos voltam para o volume com:

```bash
docker run --rm -v aloca_arquivos:/dados -v "$PWD":/copia alpine:3.22 tar xzf /copia/arquivos-AAAA-MM-DD.tgz -C /dados
```

## No dia a dia

| Comando | O que faz |
|---|---|
| `aloca ps` | O estado de cada serviço (o app fica `healthy` quando responde e o banco está no ar) |
| `aloca logs -f app` | Os logs do app |
| `aloca restart app` | Reinicia o app |
| `aloca down` | Para tudo, sem apagar os dados (os volumes ficam) |
| `curl -fsS <ALOCA_URL>/api/saude` | `{"ok":true}` com o app e o banco no ar |

**Nunca** rode `aloca down -v` em produção: o `-v` apaga os volumes, com o banco e os anexos.

## Ambiente do teste de usabilidade

Para o teste de usabilidade do TCC, o aloca sobe com este mesmo compose num banco novo, com a semente do teste em vez dos dados reais. A semente grava o campus do protótipo, os laboratórios do horário oficial de 2026 pelo nome no horário, o semestre 2027.1 de trabalho com a vistoria das salas, os cursos do PDF e os logins `participante1` e `piloto`, com o papel alocação. Turmas e aulas entram pela importação do PDF, feita pelo participante.

Depois do passo 4 da primeira vez (`pnpm db:seed`), num banco ainda sem salas nem semestres:

```bash
aloca run --rm -e NODE_ENV=development migrar pnpm db:semente:teste
```

A semente recusa `NODE_ENV=production`, e o `migrar` roda em produção: o `-e` libera só este comando. As senhas dos dois logins aparecem uma vez só.

Antes de qualquer tarefa, guarde o estado inicial, para voltar a ele entre o ensaio, o piloto e o participante:

```bash
aloca exec banco sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -Fc -f /tmp/estado-inicial.dump'
aloca cp banco:/tmp/estado-inicial.dump implantacao/copias/estado-inicial.dump
```

Para zerar, pare o app, recrie o banco a partir da cópia e suba o app de novo:

```bash
aloca stop app
aloca cp implantacao/copias/estado-inicial.dump banco:/tmp/estado-inicial.dump
aloca exec banco sh -c 'dropdb -U $POSTGRES_USER --force $POSTGRES_DB && createdb -U $POSTGRES_USER $POSTGRES_DB && pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --exit-on-error /tmp/estado-inicial.dump'
aloca start app
```

Se o ambiente de teste ficar na mesma máquina do desenvolvimento, use um nome de projeto próprio (`docker compose -p aloca-teste ...`): este compose se chama `aloca`, como o projeto do `docker-compose.yml` da raiz, e os dois usam um volume `banco-dados`. Sem o `-p`, o teste usaria o banco de desenvolvimento, e um `down -v` o apagaria.
