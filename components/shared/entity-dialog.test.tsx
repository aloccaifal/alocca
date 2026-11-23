import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { EntityDialog } from "./entity-dialog"

afterEach(cleanup)

describe("EntityDialog", () => {
  it("o salvamento que termina depois de o editor fechar não fecha o editor que abriu em seguida", async () => {
    let terminar: (motivo: string | null) => void = () => {}
    const demorado = new Promise<string | null>((resolve) => (terminar = resolve))
    const onFechar = vi.fn()
    const campos = [{ id: "nome", rotulo: "Nome", valor: "A" }]
    const { unmount } = render(<EntityDialog titulo="Alterar" campos={campos} onSalvar={() => demorado} onFechar={onFechar} />)
    fireEvent.click(screen.getByRole("button", { name: /Salvar|Gravar|Confirmar/ }))
    // O editor sai (o pai trocou de modo) antes de a gravação voltar.
    unmount()
    await act(async () => {
      terminar(null)
      await demorado
    })
    expect(onFechar).not.toHaveBeenCalled()
  })

  it("com o editor aberto, salvar com sucesso fecha", async () => {
    const onFechar = vi.fn()
    render(<EntityDialog titulo="Alterar" campos={[{ id: "nome", rotulo: "Nome", valor: "A" }]} onSalvar={async () => null} onFechar={onFechar} />)
    fireEvent.click(screen.getByRole("button", { name: /Salvar|Gravar|Confirmar/ }))
    await act(async () => {})
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
