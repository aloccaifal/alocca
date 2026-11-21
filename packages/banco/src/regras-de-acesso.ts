/**
 * Regras da conta que as telas também mostram: o formato do login e o tamanho
 * da senha. Ficam fora de `autenticacao.ts`, que só roda no servidor, para os
 * contratos e os formulários usarem os mesmos valores do Better Auth.
 */

/** Mensagem do usuário inativo, a mesma do protótipo. */
export const MENSAGEM_USUARIO_INATIVO = "Este usuário está inativo. Fale com o Administrador."

/** Regras do login, as do plugin de nome de usuário do Better Auth. */
export const REGRAS_DO_LOGIN = {
  minimo: 3,
  maximo: 30,
  formato: /^[a-zA-Z0-9_.]+$/,
  descricao: "O login tem de 3 a 30 caracteres: letras sem acento, números, ponto e sublinhado.",
} as const

/** Tamanho mínimo da senha, o padrão do Better Auth. */
export const TAMANHO_MINIMO_DA_SENHA = 8

/**
 * Tamanho máximo da senha, o padrão do Better Auth. Senha maior é recusada na
 * entrada; por isso o serviço de usuários também a recusa ao gravar.
 */
export const TAMANHO_MAXIMO_DA_SENHA = 128
