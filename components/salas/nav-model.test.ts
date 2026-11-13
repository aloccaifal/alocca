import { describe, expect, it } from "vitest"

import { crumbsFor, isActiveNav, navGroups, navTop } from "./nav-model"

const todos = [navTop, ...navGroups.flatMap((g) => g.items)]

describe("nav model", () => {
  it("lists Início plus 14 items in 4 groups", () => {
    expect(navGroups.length).toBe(4)
    expect(todos.length).toBe(15)
  })

  it("has a unique href per item", () => {
    const hrefs = todos.map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it("keeps slugs free of accents, spaces and uppercase", () => {
    for (const item of todos) {
      // "*" e não "+": o href da raiz é "/" e não tem nada depois da barra.
      expect(item.href).toMatch(/^\/[a-z0-9/-]*$/)
      if (item.href !== "/") {
        expect(item.href.includes("//")).toBe(false)
        expect(item.href.endsWith("/")).toBe(false)
      }
    }
  })
})

describe("isActiveNav", () => {
  it("matches Início only on the root", () => {
    expect(isActiveNav("/", "/")).toBe(true)
    expect(isActiveNav("/", "/salas/mapa")).toBe(false)
  })

  it("matches an exact href and its children", () => {
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas")).toBe(true)
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas/911C")).toBe(true)
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas-x")).toBe(false)
  })
})

describe("crumbsFor", () => {
  it("is a single crumb on the root", () => {
    expect(crumbsFor("/")).toEqual(["Início"])
  })

  it("is group then item on a known route", () => {
    expect(crumbsFor("/alocacao/turmas")).toEqual(["Alocação", "Turmas"])
  })

  it("falls back to the raw segment on an unknown child", () => {
    expect(crumbsFor("/salas/911C")).toEqual(["Salas", "911C"])
  })

  it("is a single crumb on a route outside the menu", () => {
    // /perfil não está no menu. Sem este caso, saía "perfil › perfil".
    expect(crumbsFor("/perfil")).toEqual(["Perfil"])
  })

  it("is a single crumb on a bare group segment", () => {
    expect(crumbsFor("/salas")).toEqual(["Salas"])
  })

  it("names the record on a route below a menu item", () => {
    // O protótipo escreve "Alocação › Turmas › 912C", não o slug da rota.
    expect(crumbsFor("/alocacao/turmas/912c-manha")).toEqual([
      "Alocação",
      "Turmas",
      "912C",
    ])
  })

  it("keeps the record in the trail on an action below it", () => {
    // /…/912c-manha/alocar é a alocação DA 912C: o código continua na trilha.
    expect(crumbsFor("/alocacao/turmas/912c-manha/alocar")).toEqual([
      "Alocação",
      "Turmas",
      "912C",
      "Alocação",
    ])
  })

  it("keeps the raw segment when the record is unknown", () => {
    expect(crumbsFor("/alocacao/turmas/nao-existe")).toEqual([
      "Alocação",
      "Turmas",
      "Nao-existe",
    ])
  })
})
