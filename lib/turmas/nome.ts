/** O nome como o banco compara as disciplinas: sem acento, sem caixa e sem espaço nas pontas. */
export function chaveDoNome(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase()
}
