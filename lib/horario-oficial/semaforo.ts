/**
 * O parse do PDF roda na própria thread que atende a requisição — o pdfjs cai no fake worker
 * porque o Node não expõe `Worker` global. Duas extrações de 185 páginas ao mesmo tempo já
 * seguram o servidor por segundos; sem limite, qualquer um que chegue à porta derruba o app
 * repetindo uploads. Este semáforo limita quantas extrações rodam e quantas esperam.
 */
export class Semaforo {
  private livres: number
  private espera: (() => void)[] = []

  constructor(
    private readonly capacidade: number,
    private readonly filaMaxima: number,
  ) {
    this.livres = capacidade
  }

  /** Tem vaga agora ou gente demais esperando? Use antes de ler o corpo da requisição. */
  temEspaco(): boolean {
    return this.livres > 0 || this.espera.length < this.filaMaxima
  }

  /** Espera a próxima vaga. `false` quando a fila está cheia e o pedido deve ser recusado. */
  async adquirir(): Promise<boolean> {
    if (this.livres > 0) {
      this.livres--
      return true
    }
    if (this.espera.length >= this.filaMaxima) return false
    await new Promise<void>((resolve) => this.espera.push(resolve))
    return true
  }

  liberar(): void {
    const proximo = this.espera.shift()
    if (proximo) proximo()
    else this.livres++
  }
}
