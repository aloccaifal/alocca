# Imagens da implantação (ver implantacao/README.md).
#
#   app         o Next em produção (server.js do .next/standalone), sem as dependências de desenvolvimento
#   ferramentas o repositório com todas as dependências: migrações e sementes (inclusive o administrador inicial)
#
# docker build --target app -t aloca-app .
# docker build --target ferramentas -t aloca-ferramentas .

ARG NODE=node:24.22.1-bookworm-slim

# --- Dependências: muda só quando o lockfile muda, e o Docker reaproveita a camada. ---
FROM ${NODE} AS dependencias
WORKDIR /aloca
# Sem scripts de instalação: o pnpm não tem nenhum, e nada de fora roda na imagem ao instalar.
RUN npm install -g --ignore-scripts pnpm@11.28.13
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/database/package.json packages/database/
COPY packages/documents/package.json packages/documents/
COPY packages/services/package.json packages/services/
# Os builds de dependência já ficam bloqueados (allowBuilds, no pnpm-workspace.yaml); aqui fica explícito.
RUN pnpm install --frozen-lockfile --ignore-scripts

# --- O código e o build do Next. O build não precisa do banco. ---
FROM dependencias AS ferramentas
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 TZ=America/Maceio
# O build não lê o banco nem o Better Auth: as variáveis só chegam quando o app roda.
RUN pnpm build
# O padrão é aplicar as migrações novas. A semente de referência (pnpm db:semente:referencia) roda à
# parte: cria o administrador inicial com a senha de ADMIN_SENHA, os papéis e as faixas padrão.
CMD ["pnpm", "db:migrar"]

# --- O app: só o que o server.js usa. ---
FROM ${NODE} AS app
WORKDIR /aloca
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=America/Maceio \
    PORT=3000 HOSTNAME=0.0.0.0 ALOCA_ARQUIVOS=/dados/arquivos
RUN mkdir -p /dados/arquivos && chown node:node /dados/arquivos
COPY --from=ferramentas --chown=node:node /aloca/.next/standalone ./
COPY --from=ferramentas --chown=node:node /aloca/.next/static ./.next/static
COPY --from=ferramentas --chown=node:node /aloca/public ./public
USER node
VOLUME ["/dados/arquivos"]
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
