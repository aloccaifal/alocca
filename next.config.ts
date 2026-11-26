import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A imagem Docker da implantação leva só o .next/standalone (server.js e o que ele usa).
  output: "standalone",
  // O pdfjs resolve o próprio worker por caminho de arquivo. Empacotado pelo bundler do
  // Next, o import vira um chunk inexistente e a rota falha em runtime (funciona no Node
  // dos testes, falha no servidor). Assim ele continua resolvendo de node_modules.
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    agentFeedback: true,
    // A importação do horário manda o semestre inteiro de uma vez; o padrão (1 MB) fica apertado.
    serverActions: { bodySizeLimit: "5mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
