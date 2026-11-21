import { describe, expect, it } from "vitest"

import { Semaforo } from "./semaforo"

const esperarMs = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe("Semaforo", () => {
  it("deixa entrar ate a capacidade e bloqueia a mais", async () => {
    const s = new Semaforo(2, 2)
    expect(await s.adquirir()).toBe(true)
    expect(await s.adquirir()).toBe(true)
    let terceiraLiberou = false
    const terceira = s.adquirir().then((v) => (terceiraLiberou = v))
    await esperarMs(10)
    expect(terceiraLiberou).toBe(false)
    s.liberar()
    expect(await terceira).toBe(true)
  })

  it("recusa quando a fila de espera esta cheia", async () => {
    const s = new Semaforo(1, 1)
    expect(await s.adquirir()).toBe(true)
    const naFila = s.adquirir()
    await esperarMs(5)
    expect(await s.adquirir()).toBe(false)
    s.liberar()
    expect(await naFila).toBe(true)
  })

  it("temEspaco recusa antes de a pessoa gastar banda enviando o arquivo", async () => {
    const s = new Semaforo(1, 1)
    expect(s.temEspaco()).toBe(true)
    await s.adquirir() // ocupa a única vaga
    const naFila = s.adquirir() // entra na fila; sem aguardar aqui, senão o teste trava
    await esperarMs(5)
    expect(s.temEspaco()).toBe(false) // vaga ocupada e fila cheia: novo upload já nasce recusado
    s.liberar()
    expect(await naFila).toBe(true)
    s.liberar()
    expect(s.temEspaco()).toBe(true)
  })

  it("devolve a vaga a quem estava na fila, sem abrir vaga nova", async () => {
    const s = new Semaforo(1, 1)
    await s.adquirir()
    const naFila = s.adquirir()
    await esperarMs(5)
    s.liberar()
    expect(await naFila).toBe(true)
    // A vaga passou para quem esperava: segue rodando uma extração só.
    const outra = s.adquirir()
    await esperarMs(5)
    expect(await Promise.race([outra, Promise.resolve("esperando")])).toBe("esperando")
    s.liberar()
  })
})
