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
          exclude: [...configDefaults.exclude, 'packages/**'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      // The database package runs in Node, against PGlite (packages/database/vitest.config.ts).
      'packages/*',
    ],
  },
})
