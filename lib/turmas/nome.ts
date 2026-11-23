/** O nome como o banco compara as disciplinas: sem acento, sem caixa e sem espaço nas pontas. */
export function chaveDoNome(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase()
}

/** Os docentes como a tela os escreve, separados por "/": "Ana Lima / Caio Reis". */
export function docentesDoTexto(texto: string): string[] {
  return texto
    .split("/")
    .map((d) => d.trim())
    .filter(Boolean)
}

/** O nome da turma sem o turno: "211C Manhã" vira "211C". */
export function codigoDaTurma(nome: string): string {
  return nome.replace(/\s+(Manhã|Tarde|Noite)$/u, "")
}
