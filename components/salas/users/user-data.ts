/*
 * Papéis, permissões e usuários do sistema.
 *
 * A matriz é `área × papel`: cada célula diz o que quem tem aquele papel pode
 * fazer naquela área — nada, consultar, ou consultar e alterar. Quem tem mais de
 * um papel soma as permissões. É a mesma matriz que o resto do sistema consulta
 * antes de deixar escrever, por isso ela mora aqui e não em cada tela.
 */

export type NivelPermissao = "" | "C" | "CA"

export const ROTULO_PERMISSAO: Record<NivelPermissao, string> = {
  "": "Sem acesso",
  C: "Consultar",
  CA: "Consultar e alterar",
}

export type Papel = { nome: string; descricao: string }

export type Usuario = {
  nome: string
  /** Login da conta institucional, sempre minúsculo. */
  login: string
  ramal: string
  papeis: string[]
  ativo: boolean
}

/** As áreas da matriz, na ordem em que aparecem na tela. */
export const AREAS = [
  "Semestres",
  "Cadastros",
  "Vistoria",
  "Horário oficial",
  "Alocação",
  "Disponibilidade e reservas",
  "Mapa de salas",
  "Administração",
]

/** O papel que ninguém perde: sem ele não haveria quem recuperasse o acesso. */
export const PAPEL_ADMIN = "Administrador"
export const AREA_ADMIN = "Administração"

export const papeisIniciais: Papel[] = [
  {
    nome: "alocação",
    descricao: "Aloca turmas, encaixes, reservas e divulga o mapa.",
  },
  {
    nome: "mapeamento",
    descricao: "Mantém cadastros de salas e faz a vistoria.",
  },
  {
    nome: PAPEL_ADMIN,
    descricao: "Gerencia usuários, papéis e permissões.",
  },
]

export const usuariosIniciais: Usuario[] = [
  {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    ramal: "2130",
    papeis: ["alocação", PAPEL_ADMIN],
    ativo: true,
  },
  {
    nome: "Marina Costa",
    login: "marina.costa",
    ramal: "2134",
    papeis: ["alocação"],
    ativo: true,
  },
  {
    nome: "Joana Prado",
    login: "joana.prado",
    ramal: "2137",
    papeis: ["mapeamento"],
    ativo: true,
  },
  {
    nome: "Tiago Ramos",
    login: "tiago.ramos",
    ramal: "2141",
    papeis: ["mapeamento"],
    ativo: true,
  },
  {
    nome: "Rogério Alves",
    login: "rogerio.alves",
    ramal: "2139",
    papeis: ["mapeamento"],
    ativo: false,
  },
]

/**
 * `permissoes[área][papel]`. A célula de `Administrador` em `Administração` é a
 * única fixa — ver `celulaFixa`.
 */
export const permissoesIniciais: Record<
  string,
  Record<string, NivelPermissao>
> = {
  Semestres: { alocação: "CA", mapeamento: "C", [PAPEL_ADMIN]: "" },
  Cadastros: { alocação: "CA", mapeamento: "CA", [PAPEL_ADMIN]: "" },
  Vistoria: { alocação: "C", mapeamento: "CA", [PAPEL_ADMIN]: "" },
  "Horário oficial": { alocação: "CA", mapeamento: "C", [PAPEL_ADMIN]: "" },
  Alocação: { alocação: "CA", mapeamento: "C", [PAPEL_ADMIN]: "" },
  "Disponibilidade e reservas": {
    alocação: "CA",
    mapeamento: "C",
    [PAPEL_ADMIN]: "",
  },
  "Mapa de salas": { alocação: "CA", mapeamento: "C", [PAPEL_ADMIN]: "" },
  [AREA_ADMIN]: { alocação: "", mapeamento: "", [PAPEL_ADMIN]: "CA" },
}

/** A conta desta demonstração — a mesma que o cabeçalho mostra. */
export const LOGIN_USUARIO_LOGADO = "paulo.lima"

/** Iniciais do círculo do avatar: primeira e última palavra. */
export function iniciaisNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return ""
  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ""
  return `${primeira}${ultima}`.toUpperCase()
}

/** Um e muitos em uma frase: "1 usuário", "3 usuários". */
export function qtd(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

/**
 * A célula que não se muda: o papel Administrador sempre pode alterar a
 * Administração. Sem essa trava, um descuido deixava o campus sem ninguém capaz
 * de devolver o acesso a quem ficou de fora.
 */
export function celulaFixa(area: string, papel: string): boolean {
  return area === AREA_ADMIN && papel === PAPEL_ADMIN
}

export const explicacoesUsuarios = {
  tela:
    "As contas com acesso ao sistema, o papel de cada uma e o que cada papel pode fazer em cada área.",
  matriz:
    "O que cada papel pode fazer em cada área. Quem tem mais de um papel soma as permissões das que tem.",
  papel:
    "Um conjunto de permissões. O usuário recebe o papel e passa a poder fazer o que o papel permite.",
}
