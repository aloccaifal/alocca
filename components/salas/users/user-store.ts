"use client"

import { useSyncExternalStore } from "react"

import { normalizarTitulo } from "../import/spreadsheet"

import {
  AREA_ADMIN,
  LOGIN_USUARIO_LOGADO,
  PAPEL_ADMIN,
  ROTULO_PERMISSAO,
  celulaFixa,
  permissoesIniciais,
  papeisIniciais,
  usuariosIniciais,
  type NivelPermissao,
  type Papel,
  type Usuario,
} from "./user-data"

/**
 * As contas do sistema em uma loja só: quem tem acesso, que papel cada uma
 * recebe e o que cada papel pode fazer em cada área.
 *
 * É aqui que se escreve. O resto do sistema lê: `pode()` responde antes de
 * deixar alterar alguma coisa, a tela de usuários mostra a matriz que esta loja
 * guarda, e mudar um papel aqui muda o que a pessoa consegue fazer na hora.
 */

type Estado = {
  usuarios: Usuario[]
  papeis: Papel[]
  permissoes: Record<string, Record<string, NivelPermissao>>
  aviso: string | null
}

const inicial: Estado = {
  usuarios: usuariosIniciais,
  papeis: papeisIniciais,
  permissoes: permissoesIniciais,
  aviso: null,
}

let estado: Estado = inicial
const inscritos = new Set<() => void>()

function publicar(proximo: Estado) {
  estado = proximo
  inscritos.forEach((avisa) => avisa())
}

function assinar(avisa: () => void) {
  inscritos.add(avisa)
  return () => void inscritos.delete(avisa)
}

function pegar() {
  return estado
}

function pegarServidor() {
  return inicial
}

/** O que a loja responde: gravou (com o aviso) ou recusou (com o motivo). */
export type Resultado = { ok: boolean; aviso: string; motivo: string }
const ok = (aviso: string): Resultado => ({ ok: true, aviso, motivo: "" })
const nao = (motivo: string): Resultado => ({ ok: false, aviso: "", motivo })

export function useUsuarios(): Usuario[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).usuarios
}
export function usePapeis(): Papel[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).papeis
}
export function usePermissoes(): Record<string, Record<string, NivelPermissao>> {
  return useSyncExternalStore(assinar, pegar, pegarServidor).permissoes
}
export function useAvisoUsuario(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

/**
 * Se a conta pode na área, já reagindo a qualquer escrita na loja: a tela que
 * pergunta isso precisa sumir da hora que o papel muda.
 */
export function usePode(area: string, acao: "C" | "A" = "A"): boolean {
  useSyncExternalStore(assinar, pegar, pegarServidor)
  return pode(area, acao)
}

export function usuariosAtuais(): Usuario[] {
  return estado.usuarios
}
export function papeisAtuais(): Papel[] {
  return estado.papeis
}
export function permissoesAtuais(): Record<string, Record<string, NivelPermissao>> {
  return estado.permissoes
}

/** A conta desta sessão. */
export function usuarioLogado(): Usuario | undefined {
  return estado.usuarios.find((u) => u.login === LOGIN_USUARIO_LOGADO)
}

/**
 * Se a conta pode na área. A pessoa soma os papéis que tem — `CA` vale também
 * para consultar, porque quem altera já viu a tela. Área fora da matriz não tem
 * o que negar.
 */
export function pode(area: string, acao: "C" | "A" = "A"): boolean {
  const linha = estado.permissoes[area]
  if (!linha) return true
  const conta = usuarioLogado()
  if (!conta?.ativo) return false
  return conta.papeis.some((p) => (linha[p] ?? "").includes(acao))
}

/** Os papéis de um usuário, com a descrição de cada um, na ordem do cadastro. */
export function papeisDoUsuario(usuario: Usuario): Papel[] {
  return estado.papeis.filter((p) => usuario.papeis.includes(p.nome))
}

export function usuariosComPapel(nome: string): Usuario[] {
  return estado.usuarios.filter((u) => u.papeis.includes(nome))
}

/** O login da conta institucional: minúsculo, sem espaço. */
const LOGIN_VALIDO = /^[a-z0-9._-]+$/

/**
 * Nada aqui se escreve sem poder sobre a Administração. A frase é a mesma em
 * toda recusa: diz o que falta e o que fazer, não só que deu erro.
 */
export const SEM_DIREITO =
  "Seu papel não permite alterar Administração. Peça a um usuário com o papel certo."

function semDireito(): Resultado | null {
  return pode(AREA_ADMIN, "A") ? null : nao(SEM_DIREITO)
}

function motivoLogin(novo: string, usuarios: Usuario[]): string {
  if (!LOGIN_VALIDO.test(novo))
    return "O usuário usa só letras minúsculas, números, ponto, traço e sublinhado."
  if (usuarios.some((u) => u.login === novo))
    return `Já existe o usuário ${novo}.`
  return ""
}

function motivoPapeis(papeis: string[]): string {
  if (!papeis.length) return "Marque ao menos um papel."
  return ""
}

/** Contas que conseguiriam alterar a Administração: ativas e com papel que pode. */
function contasQueAlteraAdmin(usuarios: Usuario[]): Usuario[] {
  return usuarios.filter(
    (u) =>
      u.ativo &&
      u.papeis.some((p) => (estado.permissoes[AREA_ADMIN]?.[p] ?? "").includes("A")),
  )
}

/**
 * O que não se pode fazer: deixar o campus sem nenhuma conta ativa capaz de
 * alterar a Administração. A célula fixa já não basta quando o último com o
 * direito perde o papel — depois disso ninguém devolve o acesso a ninguém.
 */
export function motivoSemQuemAlteraAdmin(usuarios: Usuario[]): string {
  return contasQueAlteraAdmin(usuarios).length
    ? ""
    : "Nenhuma conta restaria ativa e com papel para alterar a Administração."
}

/** Como as contas ficariam se estes registros fossem gravados sobre as atuais. */
export function contasApos(registros: RegistroUsuario[]): Usuario[] {
  const usuarios = [...estado.usuarios]
  for (const registro of registros) {
    const indice = usuarios.findIndex((u) => u.login === registro.login)
    if (indice < 0) usuarios.push({ ...registro })
    else usuarios[indice] = { ...usuarios[indice], ...registro }
  }
  return usuarios
}

function publicarUsuarios(usuarios: Usuario[], aviso: string): Resultado {
  publicar({ ...estado, usuarios, aviso })
  return ok(aviso)
}

/**
 * Cadastrar uma conta. O login é o que identifica: dois cadastros com o mesmo
 * login seriam duas contas para a mesma pessoa.
 */
export function cadastrarUsuario(dados: {
  nome: string
  login: string
  ramal: string
  papeis: string[]
}): Resultado {
  const sem = semDireito()
  if (sem) return sem
  const nome = dados.nome.trim()
  const login = dados.login.trim().toLowerCase()
  if (!nome) return nao("Informe o nome.")
  const papelDesconhecido = dados.papeis.find(
    (p) => !estado.papeis.some((x) => x.nome === p),
  )
  const motivo =
    motivoPapeis(dados.papeis) ||
    motivoLogin(login, estado.usuarios) ||
    (papelDesconhecido ? `O papel ${papelDesconhecido} não existe.` : "")
  if (motivo) return nao(motivo)

  const usuario: Usuario = {
    nome,
    login,
    ramal: dados.ramal.trim(),
    papeis: [...dados.papeis],
    ativo: true,
  }
  return publicarUsuarios(
    [...estado.usuarios, usuario],
    `${nome} cadastrado com o papel ${dados.papeis.join(", ")}.`,
  )
}

/** Trocar os papéis de uma conta e se ela está ativa. */
export function salvarPapeis(
  login: string,
  papeis: string[],
  ativo: boolean,
): Resultado {
  const sem = semDireito()
  if (sem) return sem
  const alvo = estado.usuarios.find((u) => u.login === login)
  if (!alvo) return nao(`O usuário ${login} não está cadastrado.`)
  const resultantes = estado.usuarios.map((u) =>
    u.login === login ? { ...u, papeis: [...papeis], ativo } : u,
  )
  const motivo =
    motivoPapeis(papeis) || motivoSemQuemAlteraAdmin(resultantes)
  if (motivo) return nao(motivo)

  return publicarUsuarios(resultantes, `Papéis de ${alvo.nome} salvos.`)
}

function publicarPermissoes(
  permissoes: Record<string, Record<string, NivelPermissao>>,
  aviso: string,
): Resultado {
  publicar({ ...estado, permissoes, aviso })
  return ok(aviso)
}

/**
 * Uma célula da matriz. A de `Administrador` em `Administração` não se mexe: é o
 * que impede o campus de ficar sem quem devolva o acesso.
 */
export function definirPermissao(
  area: string,
  papel: string,
  valor: NivelPermissao,
): Resultado {
  const sem = semDireito()
  if (sem) return sem
  if (celulaFixa(area, papel))
    return nao(
      "A permissão de Administração do papel Administrador é fixa: sem ela ninguém recuperaria o acesso.",
    )
  const linha = estado.permissoes[area]
  if (!linha) return nao(`A área ${area} não está na matriz.`)
  if (!estado.papeis.some((p) => p.nome === papel))
    return nao(`O papel ${papel} não existe.`)

  return publicarPermissoes(
    { ...estado.permissoes, [area]: { ...linha, [papel]: valor } },
    `${papel} em ${area}: ${ROTULO_PERMISSAO[valor].toLowerCase()}.`,
  )
}

/**
 * Criar papel. `base` diz de onde partir: `"consulta"` dá só consulta em tudo
 * menos Administração, `"nada"` deixa tudo sem acesso, e `papel:<nome>` copia as
 * permissões de um papel que já existe.
 */
export function criarPapel(dados: {
  nome: string
  descricao: string
  base: string
}): Resultado {
  const sem = semDireito()
  if (sem) return sem
  const nome = dados.nome.trim()
  if (!nome) return nao("Informe o nome.")
  if (
    estado.papeis.some((p) => normalizarTitulo(p.nome) === normalizarTitulo(nome))
  )
    return nao(`Já existe um papel com o nome ${nome}.`)

  const copiarDe = dados.base.startsWith("papel:")
    ? dados.base.slice("papel:".length)
    : null
  if (copiarDe && !estado.papeis.some((p) => p.nome === copiarDe))
    return nao(`O papel ${copiarDe} não existe.`)

  const permissoes: Record<string, Record<string, NivelPermissao>> = {}
  for (const [area, porPapel] of Object.entries(estado.permissoes)) {
    const valor: NivelPermissao = copiarDe
      ? (porPapel[copiarDe] ?? "")
      : dados.base === "nada"
        ? ""
        : area === AREA_ADMIN
          ? ""
          : "C"
    permissoes[area] = { ...porPapel, [nome]: celulaFixa(area, nome) ? "CA" : valor }
  }

  publicar({
    ...estado,
    papeis: [
      ...estado.papeis,
      { nome, descricao: dados.descricao.trim() || "Sem descrição." },
    ],
    permissoes,
    aviso: `Papel ${nome} criado. Ajuste as permissões e atribua aos usuários.`,
  })
  return ok(`Papel ${nome} criado.`)
}

/** O que impede excluir o papel — vazio quando pode. */
export function motivoNaoExcluirPapel(nome: string): string {
  if (nome === PAPEL_ADMIN)
    return "O papel Administrador não se exclui: é ele que devolve o acesso a quem ficou de fora."
  const comOPapel = usuariosComPapel(nome)
  if (comOPapel.length)
    return `O papel ${nome} está com ${comOPapel
      .map((u) => u.nome)
      .join(", ")}. Tire o papel desses usuários antes de excluir.`
  return ""
}

export function excluirPapel(nome: string): Resultado {
  const sem = semDireito()
  if (sem) return sem
  const bloqueio = motivoNaoExcluirPapel(nome)
  if (bloqueio) return nao(bloqueio)

  const permissoes: Record<string, Record<string, NivelPermissao>> = {}
  for (const [area, porPapel] of Object.entries(estado.permissoes)) {
    permissoes[area] = Object.fromEntries(
      Object.entries(porPapel).filter(([p]) => p !== nome),
    )
  }
  publicar({
    ...estado,
    papeis: estado.papeis.filter((p) => p.nome !== nome),
    permissoes,
    aviso: `Papel ${nome} excluído.`,
  })
  return ok(`Papel ${nome} excluído.`)
}

/** O que a planilha de usuários traz por linha. */
export type RegistroUsuario = {
  nome: string
  login: string
  ramal: string
  papeis: string[]
  ativo: boolean
}

/**
 * Gravar a planilha: linha que já tinha conta atualiza, o resto entra nova. A
 * conferência já aconteceu na prévia — aqui só se escreve o que foi aceito.
 */
export function importarUsuarios(registros: RegistroUsuario[]): {
  incluidos: number
  atualizados: number
  motivo?: string
} {
  const sem = semDireito()
  if (sem) return { incluidos: 0, atualizados: 0, motivo: sem.motivo }

  // nada entra se a planilha deixasse o campus sem quem devolvesse o acesso
  const bloqueio = motivoSemQuemAlteraAdmin(contasApos(registros))
  if (bloqueio) return { incluidos: 0, atualizados: 0, motivo: bloqueio }

  const antes = estado.usuarios
  const usuarios = contasApos(registros)
  const atualizados = registros.filter((r) =>
    antes.some((u) => u.login === r.login),
  ).length
  const incluidos = usuarios.length - antes.length

  publicar({
    ...estado,
    usuarios,
    aviso:
      incluidos + atualizados === 0
        ? null
        : `${incluidos} ${incluidos === 1 ? "conta incluída" : "contas incluídas"}, ${atualizados} ${atualizados === 1 ? "atualizada" : "atualizadas"}.`,
  })
  return { incluidos, atualizados }
}

export function resetarUsuarios() {
  publicar(inicial)
}
