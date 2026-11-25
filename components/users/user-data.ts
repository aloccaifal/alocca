export function iniciaisNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return ""
  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ""
  return `${primeira}${ultima}`.toUpperCase()
}

export function qtd(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

export const explicacoesUsuarios = {
  tela:
    "As contas com acesso ao sistema, o papel de cada uma e o que cada papel pode fazer em cada área.",
  matriz:
    "O que cada papel pode fazer em cada área. Quem tem mais de um papel soma as permissões das que tem.",
  papel:
    "Um conjunto de permissões. O usuário recebe o papel e passa a poder fazer o que o papel permite.",
}
