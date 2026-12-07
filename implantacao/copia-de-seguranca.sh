#!/bin/sh
# Cópia de segurança do Alocca: o banco (pg_dump) e os anexos das reservas, com a data no nome.
#
#   implantacao/copia-de-seguranca.sh [pasta de destino]
#
# Sem destino, grava em implantacao/copias/. Não depende de apelido nem da pasta atual: serve
# para o cron. Guarde as cópias também fora do servidor.
set -eu

PASTA=$(cd "$(dirname "$0")" && pwd)
DESTINO=${1:-$PASTA/copias}
DATA=$(date +%F)
COMPOSE="docker compose -f $PASTA/docker-compose.yml --env-file $PASTA/.env"

mkdir -p "$DESTINO"

# O banco, no formato do pg_restore. Grava num temporário e só renomeia se o dump terminou bem.
$COMPOSE exec -T banco sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DESTINO/aloca-$DATA.dump.parcial"
mv "$DESTINO/aloca-$DATA.dump.parcial" "$DESTINO/aloca-$DATA.dump"

# Os anexos, do volume do app.
docker run --rm -v aloca_arquivos:/dados:ro -v "$DESTINO":/copia alpine:3.22 \
  tar czf "/copia/arquivos-$DATA.tgz" -C /dados .

echo "Cópia gravada em $DESTINO: aloca-$DATA.dump e arquivos-$DATA.tgz"
