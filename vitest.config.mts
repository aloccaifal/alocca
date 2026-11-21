import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    alias: {
      // `server-only` é resolvido pelo bundler do Next e não existe como pacote instalado;
      // sem este alias, qualquer teste que importe lib/auth falha antes de rodar.
      'server-only': './test/stubs/server-only.ts',
    },
  },
  test: {
    projects: [
      {
        // The screens: jsdom, co-located *.test.* files.
        extends: true,
        test: {
          name: 'telas',
          environment: 'jsdom',
          // lets @testing-library/react register its afterEach cleanup
          globals: true,
          // Playwright owns tests/*.spec.ts; vitest only runs co-located *.test.*
          include: ['**/*.test.ts', '**/*.test.tsx'],
          // Each package under packages/ runs as its own project (its own vitest.config.ts).
          // lib/ and app/ need Node: pdfjs-dist and node:crypto do not exist under jsdom.
          exclude: [...configDefaults.exclude, 'packages/**', 'lib/**', 'app/**'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        // Server-side code: the PDF extractor and its route handler run in Node.
        extends: true,
        test: {
          name: 'servidor',
          environment: 'node',
          include: ['lib/**/*.test.ts', 'app/**/*.test.ts'],
        },
      },
      // The database package runs in Node, against PGlite (packages/banco/vitest.config.ts).
      'packages/*',
    ],
  },
})
