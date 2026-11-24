/**
 * Contexto de cada chamada a um serviço (plano dos serviços, S2): o banco, quem
 * pediu e as permissões dessa pessoa. Os arquivos e o gerador de PDF são
 * opcionais: sem eles, valem os do servidor (S11).
 *
 * O serviço não lê cookie nem cabeçalho. Na aplicação, o contexto sai da sessão
 * (`lib/services.ts`, na integração); nos testes, dos usuários da semente.
 */
import type { ConversorDePdf } from "@aloca/documents"
import type { Executor } from "@aloca/database"
import { permissoesDoUsuario } from "@aloca/database/auth"
import type { Permissoes } from "@aloca/contracts"

import type { Armazenamento } from "./files/storage"

export interface Contexto {
  /** O banco do app, ou uma transação aberta (nos testes). */
  db: Executor
  /** Quem pediu. É o autor das gravações (RNF013). */
  usuario: { id: number }
  /** O nível de cada área para quem pediu (RN45). */
  permissoes: Permissoes
  /**
   * Onde ficam os arquivos enviados (A9). Sem ele, a pasta de `ALOCA_ARQUIVOS`.
   * Os testes passam um armazenamento em memória.
   */
  arquivos?: Armazenamento
  /** Quem converte o HTML dos documentos em PDF (A6). Sem ele, o Gotenberg de `GOTENBERG_URL`. */
  pdf?: ConversorDePdf
}

/**
 * Monta o contexto de um usuário, com as permissões lidas do banco. Quem chama
 * já conferiu a sessão e que o usuário está ativo (RN46).
 */
export async function criarContexto(db: Executor, usuarioId: number): Promise<Contexto> {
  return { db, usuario: { id: usuarioId }, permissoes: await permissoesDoUsuario(db, usuarioId) }
}
