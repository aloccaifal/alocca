/**
 * Pacote do banco: schema do Drizzle, relações, migrações e acesso aos dados.
 * Só roda no servidor (o `cliente` importa `server-only`). As telas não
 * importam este pacote; quem usa são os serviços (arquitetura, A2).
 */
export * as schema from "./schema"
export { relacoes } from "./relations"
export type { Data, Executor, Relacoes, Transacao } from "./types"
export { banco, type BancoDoApp, criarBanco, FUSO } from "./client"
export { comAutor, ConflitoDeUso, conferirConflito, type OpcoesDoAutor, SalaInexistente, travarSalas, type UsoPretendido } from "./transaction"
export { type Motivo, type Recusa, RecusaDoBanco, traduzirRecusa } from "./errors"
export {
  aulasForaDaSala,
  capacidadeDasSalas,
  defeitosDasSalas,
  quantidadeConsideradaDasAulas,
  quantidadeConsideradaDasTurmas,
  TIPOS_DE_USO,
  type TipoDeUso,
  type UsoDaSala,
  usosDaSala,
  usosDasSalas,
} from "./queries"
