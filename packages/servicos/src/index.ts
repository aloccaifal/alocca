/**
 * Camada de serviços (arquitetura, A2; plano dos serviços).
 *
 * As regras de negócio de cada área, com a conferência de permissão (A8) e as
 * gravações com autor (A4). As páginas (componentes de servidor) e as ações de
 * servidor chamam estas funções; as telas não importam o banco. Só roda no
 * servidor.
 */
import "server-only"

export { type Contexto, criarContexto } from "./contexto"
export {
  Conflito,
  EntradaInvalida,
  ErroDoServico,
  type ErroParaATela,
  type ErrosDosCampos,
  NaoEncontrado,
  RegraRecusada,
  SemPermissao,
  type TipoDeErro,
  traduzirErro,
} from "./erros"
export { alteracao, consulta, daSessao, type Definicao, exigir, type Operacao } from "./operacao"

// Sessão
export { quemEntrou } from "./sessao/quem-entrou"

// Administração
export { historico, historicoDoRegistro } from "./administracao/historico"
export { alterarPapel, definirPermissao, excluirPapel, incluirPapel, listarPapeis } from "./administracao/papeis"
export {
  alterarUsuario,
  desativarUsuario,
  incluirUsuario,
  listarUsuarios,
  reativarUsuario,
  redefinirSenha,
} from "./administracao/usuarios"
