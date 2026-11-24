import { describe, expect, it } from "vitest"

import { filtrosDoHistorico, urlDoHistorico } from "./history-filters"

describe("filtrosDoHistorico", () => {
  it("lê da URL o usuário, o tipo de registro, a ação, o registro, o período e a página", () => {
    expect(
      filtrosDoHistorico({ usuario: "3", tipo: "sala", acao: "alteracao", registro: " 12 ", de: "2026-03-01", ate: "2026-03-31", pagina: "2" }),
    ).toEqual({ usuarioId: 3, entidade: "sala", acao: "alteracao", registroId: "12", de: "2026-03-01", ate: "2026-03-31", pagina: 2 })
  })

  it("ignora o que não vale: tipo e ação desconhecidos, data inválida, id e página que não são números", () => {
    expect(filtrosDoHistorico({ usuario: "x", tipo: "senha", acao: "apagar", de: "2026-02-30", ate: "ontem", pagina: "0", registro: "  " })).toEqual({ pagina: 1 })
  })

  it("período invertido: fica só o início, para o serviço não recusar a tela", () => {
    expect(filtrosDoHistorico({ de: "2026-04-10", ate: "2026-04-01" })).toEqual({ de: "2026-04-10", pagina: 1 })
  })
})

describe("urlDoHistorico", () => {
  it("escreve a aba e só os filtros usados; a primeira página não aparece", () => {
    expect(urlDoHistorico({ entidade: "reserva", de: "2026-03-01", pagina: 1 })).toBe("aba=historico&tipo=reserva&de=2026-03-01")
    expect(urlDoHistorico({ usuarioId: 3, acao: "exclusao", registroId: "BPRI-1-01", ate: "2026-03-31", pagina: 4 })).toBe(
      "aba=historico&usuario=3&acao=exclusao&registro=BPRI-1-01&ate=2026-03-31&pagina=4",
    )
  })
})
