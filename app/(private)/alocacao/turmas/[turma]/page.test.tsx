import { describe, expect, it } from "vitest"

import DetalheTurmaPage, {
  generateMetadata,
  generateStaticParams,
} from "./page"
import { turmas } from "@/components/salas/classes/classes-data"

describe("rota de detalhe da turma", () => {
  it("prerenders one page per class in the fixture", () => {
    const params = generateStaticParams()
    expect(params).toHaveLength(turmas.length)
    expect(params.map((p) => p.turma)).toEqual(turmas.map((t) => t.id))
  })

  it("titles the page with the class code, not the route slug", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ turma: "912c-manha" }),
    })
    expect(metadata.title).toBe("912C · Turmas")
  })

  it("has no title to invent for a class that does not exist", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ turma: "999x-noite" }),
    })
    expect(metadata.title).toBe("Turma")
  })

  it("is a server component taking the awaited segment", () => {
    expect(typeof DetalheTurmaPage).toBe("function")
  })
})
