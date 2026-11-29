import { describe, expect, it } from "vitest"

import { crumbsFor, gruposDoUsuario, isActiveNav, navGroups, navTop } from "./nav-model"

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
  it("a preparação do semestre diz qual semestre, e volta a Semestres", () => {
    expect(crumbsFor("/preparacao/semestres/2026.2/preparar")).toEqual([
      { label: "Preparação" },
      { label: "Semestres", href: "/preparacao/semestres" },
      { label: "Preparar 2026.2" },
    ])
  })

  it("is a single crumb on the root", () => {
    expect(crumbsFor("/")).toEqual([{ label: "Início" }])
  })

  it("is group then item on a known route", () => {
    expect(crumbsFor("/alocacao/turmas")).toEqual([
      { label: "Alocação" },
      { label: "Turmas" },
    ])
  })

  it("links the item step so the list stays one click away", () => {
    // Quem está no detalhe volta para a lista pelo degrau "Turmas".
    expect(crumbsFor("/alocacao/turmas/912c-manha")).toEqual([
      { label: "Alocação" },
      { label: "Turmas", href: "/alocacao/turmas" },
      { label: "912C" },
    ])
  })

  it("links the record step on an action below it", () => {
    expect(crumbsFor("/alocacao/turmas/912c-manha/alocar")).toEqual([
      { label: "Alocação" },
      { label: "Turmas", href: "/alocacao/turmas" },
      { label: "912C", href: "/alocacao/turmas/912c-manha" },
      { label: "Alocação" },
    ])
  })

  it("never links the group step", () => {
    /*
      Nenhum grupo tem página própria — /alocacao é 404. Um degrau que leva a um
      404 é pior que o texto, então nenhum degrau de grupo tem href.
    */
    for (const rota of [
      "/alocacao/pendencias",
      "/salas/mapa",
      "/preparacao/cadastros",
      "/administracao/usuarios",
    ])
      expect(crumbsFor(rota)[0].href).toBeUndefined()
  })

  it("falls back to the raw segment on an unknown child", () => {
    expect(crumbsFor("/salas/911C")).toEqual([{ label: "Salas" }, { label: "911C" }])
  })

  it("is a single crumb on a route outside the menu", () => {
    // /perfil não está no menu. Sem este caso, saía "perfil › perfil".
    expect(crumbsFor("/perfil")).toEqual([{ label: "Perfil" }])
  })

  it("is a single crumb on a bare group segment", () => {
    expect(crumbsFor("/salas")).toEqual([{ label: "Salas" }])
  })

  it("keeps the raw segment when the record is unknown", () => {
    expect(crumbsFor("/alocacao/turmas/nao-existe")).toEqual([
      { label: "Alocação" },
      { label: "Turmas", href: "/alocacao/turmas" },
      { label: "Nao-existe" },
    ])
  })

  it("names a screen below the map by its own label", () => {
    expect(crumbsFor("/salas/mapa/versoes")).toEqual([
      { label: "Salas" },
      { label: "Mapa de salas", href: "/salas/mapa" },
      { label: "Versões" },
    ])
    expect(crumbsFor("/salas/mapa/placas")).toEqual([
      { label: "Salas" },
      { label: "Mapa de salas", href: "/salas/mapa" },
      { label: "Placas" },
    ])
  })

  it("names a class of the database by the code in its URL", () => {
    // O cabeçalho não lê o banco: o código vem do slug, sem o id e sem o turno.
    expect(crumbsFor("/alocacao/turmas/12-211c-manha")).toEqual([
      { label: "Alocação" },
      { label: "Turmas", href: "/alocacao/turmas" },
      { label: "211C" },
    ])
    expect(crumbsFor("/alocacao/turmas/12-211c-manha/alocar")[2]).toEqual({
      label: "211C",
      href: "/alocacao/turmas/12-211c-manha",
    })
  })

  it("uses the label it is given for a segment", () => {
    expect(crumbsFor("/alocacao/turmas/12-211c-manha", { "12-211c-manha": "211C Manhã" })[2]).toEqual({
      label: "211C Manhã",
    })
  })
})

describe("gruposDoUsuario", () => {
  const todas = {
    semestres: "consultar",
    cadastros: "consultar_e_alterar",
    vistoria: "consultar",
    horario_oficial: "consultar",
    alocacao: "consultar_e_alterar",
    disponibilidade_e_reservas: "consultar_e_alterar",
    mapa_de_salas: "consultar_e_alterar",
    administracao: "sem_acesso",
  } as const

  it("tira do menu as telas sem acesso e o grupo que fica vazio", () => {
    const grupos = gruposDoUsuario(todas)
    expect(grupos.map((g) => g.slug)).toEqual(["alocacao", "salas", "preparacao"])
  })

  it("só consultar ainda mostra a tela", () => {
    const grupos = gruposDoUsuario({ ...todas, vistoria: "consultar", administracao: "consultar" })
    expect(grupos.find((g) => g.slug === "preparacao")!.items.map((i) => i.label)).toContain("Vistoria")
    expect(grupos.map((g) => g.slug)).toContain("administracao")
  })
})
