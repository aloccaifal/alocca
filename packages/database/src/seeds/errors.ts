/** A semente foi recusada por uma condição do banco, como já ter dados. */
export class SementeRecusada extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = "SementeRecusada"
  }
}
