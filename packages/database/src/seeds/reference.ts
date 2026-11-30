/**
 * Semente de referência (plano do banco, fase 6): os papéis e as permissões
 * por área, que todo ambiente precisa, inclusive a implantação.
 *
 * Os valores são os do protótipo (`dados.js`, `papeis` e `permissoes`), escritos
 * aqui em TypeScript: a semente de referência não depende do arquivo do
 * protótipo, que é só para desenvolvimento.
 *
 * Só inclui o que falta: papel que já existe fica como está, porque a
 * Administração pode ter mudado as permissões dele. A exceção é o
 * Administrador, que fica sempre com todas as áreas liberadas, para poder
 * corrigir qualquer coisa.
 */
import { eq, inArray, sql } from "drizzle-orm"

import { type AreaSistema, type NivelPermissao, papel, permissao } from "../schema"
import type { Transacao } from "../types"

/** Nome do papel de quem cadastra usuários e define papéis e permissões (glossário: Administrador). */
export const PAPEL_ADMINISTRADOR = "Administrador"

export interface PapelDeReferencia {
  nome: string
  descricao: string
  permissoes: Record<AreaSistema, NivelPermissao>
}

const C = "consultar" as const
const CA = "consultar_e_alterar" as const
const SEM = "sem_acesso" as const

/** Os três papéis do protótipo. O Administrador consulta e altera todas as áreas. */
export const PAPEIS_DE_REFERENCIA: readonly PapelDeReferencia[] = [
  {
    nome: "alocação",
    descricao: "Aloca turmas, encaixes, reservas e divulga o mapa.",
    permissoes: {
      semestres: CA,
      cadastros: CA,
      vistoria: C,
      horario_oficial: CA,
      alocacao: CA,
      disponibilidade_e_reservas: CA,
      mapa_de_salas: CA,
      administracao: SEM,
    },
  },
  {
    nome: "mapeamento",
    descricao: "Mantém cadastros de salas e faz a vistoria.",
    permissoes: {
      semestres: C,
      cadastros: CA,
      vistoria: CA,
      horario_oficial: C,
      alocacao: C,
      disponibilidade_e_reservas: C,
      mapa_de_salas: C,
      administracao: SEM,
    },
  },
  {
    nome: PAPEL_ADMINISTRADOR,
    descricao: "Gerencia usuários, papéis e permissões, e pode alterar todas as áreas.",
    permissoes: {
      semestres: CA,
      cadastros: CA,
      vistoria: CA,
      horario_oficial: CA,
      alocacao: CA,
      disponibilidade_e_reservas: CA,
      mapa_de_salas: CA,
      administracao: CA,
    },
  },
]

/**
 * Inclui os papéis de referência que faltam, com as permissões deles. Roda numa
 * transação que já tem o autor (`comAutor`), por causa do histórico. Devolve o
 * id de cada papel de referência, pelo nome, inclusive os que já existiam.
 */
export async function gravarPapeisDeReferencia(tx: Transacao): Promise<Map<string, number>> {
  const nomes = PAPEIS_DE_REFERENCIA.map((p) => p.nome)
  const existentes = await tx.select({ id: papel.id, nome: papel.nome }).from(papel).where(inArray(papel.nome, nomes))
  const ids = new Map(existentes.map((p) => [p.nome, p.id]))

  for (const referencia of PAPEIS_DE_REFERENCIA) {
    const existente = ids.get(referencia.nome)
    if (existente !== undefined && referencia.nome === PAPEL_ADMINISTRADOR) {
      await tx
        .insert(permissao)
        .values(permissoesDe(existente, referencia))
        .onConflictDoUpdate({ target: [permissao.papelId, permissao.area], set: { nivel: sql`excluded.nivel` } })
    }
    if (existente !== undefined) continue
    const [novo] = await tx
      .insert(papel)
      .values({ nome: referencia.nome, descricao: referencia.descricao })
      .returning({ id: papel.id })
    await tx.insert(permissao).values(permissoesDe(novo.id, referencia))
    ids.set(referencia.nome, novo.id)
  }
  return ids
}

function permissoesDe(papelId: number, referencia: PapelDeReferencia) {
  return Object.entries(referencia.permissoes).map(([area, nivel]) => ({ papelId, area: area as AreaSistema, nivel }))
}

/** Id do papel pelo nome, ou erro claro se ele não existir. */
export async function idDoPapel(tx: Transacao, nome: string) {
  const [encontrado] = await tx.select({ id: papel.id }).from(papel).where(eq(papel.nome, nome))
  if (!encontrado) throw new Error(`Papel não encontrado: ${nome}. Rode a semente de referência.`)
  return encontrado.id
}
