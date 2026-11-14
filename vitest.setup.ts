import { vi } from "vitest"

/*
 * jsdom não monta o app router, e usar useRouter() fora dele lança "invariant
 * expected app router to be mounted". As telas que navegam por clique de linha
 * precisam do router em teste; o push fica espiável.
 */
vi.mock("next/navigation", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/navigation")>()
  return {
    ...mod,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      prefetch: vi.fn(),
      back: vi.fn(),
    }),
  }
})

// jsdom não implementa matchMedia; hooks/use-mobile (usado pela sidebar) depende dela.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: () => false,
  }),
})
