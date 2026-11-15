/**
 * Entrada `@aloca/banco/autenticacao`: a configuração do Better Auth, os
 * usuários e as permissões. Só roda no servidor.
 */
export {
  type Autenticacao,
  criarAutenticacao,
  MENSAGEM_USUARIO_INATIVO,
  type OpcoesDaAutenticacao,
  REGRAS_DO_LOGIN,
  TAMANHO_MINIMO_DA_SENHA,
} from "./autenticacao"
export {
  type DadosDoUsuario,
  desativarUsuario,
  incluirPrimeiroAdministrador,
  incluirUsuario,
  normalizarLogin,
  PAPEL_ADMINISTRADOR,
  papeisDoUsuario,
  pode,
  type Permissoes,
  permissoesDoUsuario,
  reativarUsuario,
  redefinirSenha,
  UsuarioRecusado,
} from "./usuarios"
