import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    projects: [
      {
        // As telas: jsdom, com os *.test.* ao lado do código.
        extends: true,
        test: {
          name: 'telas',
          environment: 'jsdom',
          // deixa o @testing-library/react registrar a limpeza no afterEach
          globals: true,
          include: ['**/*.test.ts', '**/*.test.tsx'],
          // Cada pacote em packages/ roda como um projeto próprio (com o seu vitest.config.ts).
          // lib/ e app/ precisam do Node: pdfjs-dist e node:crypto não existem no jsdom.
          // Os formulários em app/ (*.test.tsx) também são telas e ficam aqui.
          exclude: [...configDefaults.exclude, 'packages/**', 'lib/**', 'app/**/*.test.ts'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        // Código do servidor: o leitor do PDF e as rotas rodam no Node.
        extends: true,
        test: {
          name: 'servidor',
          alias: {
            // `server-only` lança fora do Next; nos testes ele não faz nada.
            'server-only': fileURLToPath(new URL('./packages/services/test/stubs/server-only.ts', import.meta.url)),
          },
          environment: 'node',
          include: ['lib/**/*.test.ts', 'app/**/*.test.ts'],
        },
      },
      // Os pacotes rodam no Node; o do banco, no PGlite (packages/database/vitest.config.ts).
      // Só os arquivos de config: uma pasta que sobrou em packages/ (como o node_modules de um
      // pacote renomeado) viraria um projeto com o nome da config mais próxima e daria conflito.
      'packages/*/vitest.config.ts',
    ],
  },
})
