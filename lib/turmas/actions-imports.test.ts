import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { describe, expect, it } from "vitest"

const raiz = resolve(__dirname, "../..")

/** Os arquivos do projeto que `entrada` importa em tempo de execução (sem `import type`), de forma transitiva. */
function alcancados(entrada: string): Set<string> {
  const vistos = new Set<string>()
  const fila = [entrada]
  while (fila.length) {
    const arquivo = fila.pop()!
    if (vistos.has(arquivo)) continue
    vistos.add(arquivo)
    const texto = readFileSync(arquivo, "utf8")
    for (const m of texto.matchAll(/^(?:import|export)\s(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm)) {
      const alvo = m[1].startsWith("@/") ? resolve(raiz, m[1].slice(2)) : m[1].startsWith(".") ? resolve(dirname(arquivo), m[1]) : null
      const achado = alvo && [".ts", ".tsx", "/index.ts"].map((e) => alvo + e).find(existsSync)
      if (achado) fila.push(achado)
    }
  }
  return vistos
}

describe("lib/turmas/actions.ts", () => {
  it("não alcança, em tempo de execução, módulo de cliente nem store em memória", () => {
    const arquivos = [...alcancados(resolve(raiz, "lib/turmas/actions.ts"))]
    const cliente = arquivos.filter((a) => /^\s*["']use client["']/.test(readFileSync(a, "utf8")) || /store/.test(a))
    expect(cliente.map((a) => a.replace(raiz, ""))).toEqual([])
  })
})

describe("lib/encaixes/actions.ts", () => {
  it("não alcança, em tempo de execução, módulo de cliente nem store em memória", () => {
    const arquivos = [...alcancados(resolve(raiz, "lib/encaixes/actions.ts"))]
    const cliente = arquivos.filter((a) => /^\s*["']use client["']/.test(readFileSync(a, "utf8")) || /store/.test(a))
    expect(cliente.map((a) => a.replace(raiz, ""))).toEqual([])
  })
})

describe("lib/usos/actions.ts", () => {
  it("não alcança, em tempo de execução, módulo de cliente nem store em memória", () => {
    const arquivos = [...alcancados(resolve(raiz, "lib/usos/actions.ts"))]
    const cliente = arquivos.filter((a) => /^\s*["']use client["']/.test(readFileSync(a, "utf8")) || /store/.test(a))
    expect(cliente.map((a) => a.replace(raiz, ""))).toEqual([])
  })
})

describe("lib/mapa/actions.ts", () => {
  it("não alcança, em tempo de execução, módulo de cliente nem store em memória", () => {
    const arquivos = [...alcancados(resolve(raiz, "lib/mapa/actions.ts"))]
    const cliente = arquivos.filter((a) => /^\s*["']use client["']/.test(readFileSync(a, "utf8")) || /store/.test(a))
    expect(cliente.map((a) => a.replace(raiz, ""))).toEqual([])
  })
})
