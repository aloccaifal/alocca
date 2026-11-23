import { describe, expect, it } from "vitest"

import { titleCase } from "./text-case"

describe("titleCase", () => {
  it("primeira letra maiúscula e o resto minúsculo", () => {
    expect(titleCase("GESTÃO DE PESSOAS EM TECNOLOGIA")).toBe("Gestão de Pessoas em Tecnologia")
    expect(titleCase("DANIELLE COTTA")).toBe("Danielle Cotta")
  })

  it("conectivo fica minúsculo, menos quando abre o nome ou um trecho depois da barra", () => {
    expect(titleCase("PSICOLOGIA DAS RELAÇÕES HUMANAS")).toBe("Psicologia das Relações Humanas")
    expect(titleCase("EDUCAÇÃO E DESENVOLVIMENTO SUSTENTÁVEL")).toBe("Educação e Desenvolvimento Sustentável")
    expect(titleCase("A ARTE DO TEATRO")).toBe("A Arte do Teatro")
    expect(titleCase("PROJETOS INDUSTRIAIS / MÁQUINAS ELÉTRICAS")).toBe("Projetos Industriais / Máquinas Elétricas")
  })

  it("número romano e sigla conhecida ficam em maiúsculas", () => {
    expect(titleCase("FÍSICA GERAL III")).toBe("Física Geral III")
    expect(titleCase("LÍNGUA INGLESA II")).toBe("Língua Inglesa II")
    expect(titleCase("ROMULO AFONSO LUNA V DE OMENA")).toBe("Romulo Afonso Luna V de Omena")
    expect(titleCase("ORIENTAÇÃO DE TCC")).toBe("Orientação de TCC")
  })

  it("palavra com hífen e com número", () => {
    expect(titleCase("ÉTICA SÓCIO-AMBIENTAL")).toBe("Ética Sócio-Ambiental")
    expect(titleCase("TÓPICOS 2B")).toBe("Tópicos 2B")
  })

  it("texto que já tem minúscula fica como veio", () => {
    expect(titleCase("Lab de Eletrônica")).toBe("Lab de Eletrônica")
    expect(titleCase("LaBIM I")).toBe("LaBIM I")
  })
})
