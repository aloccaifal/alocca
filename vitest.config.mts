import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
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
          // The forms under app/ (*.test.tsx) are screens too and stay here.
          exclude: [...configDefaults.exclude, 'packages/**', 'lib/**', 'app/**/*.test.ts'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        // Server-side code: the PDF extractor and its route handler run in Node.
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
      // The database package runs in Node, against PGlite (packages/database/vitest.config.ts).
      // Only the config files: a leftover folder under packages/ (say, node_modules of a renamed
      // package) would otherwise become a project named after the nearest config and clash.
      'packages/*/vitest.config.ts',
    ],
  },
})
