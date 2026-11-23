/**
 * Áreas do sistema e níveis de permissão (RF099, RF100).
 *
 * Os valores vêm do enum do banco (`@aloca/database/schema`), para não existir uma
 * segunda lista. Os rótulos são os das telas do protótipo.
 */
import { areaSistema, nivelPermissao } from "@aloca/database/schema"
import { z } from "zod"

export const AREAS = areaSistema.enumValues
export type Area = (typeof AREAS)[number]
export const area = z.enum(AREAS)

export const NIVEIS = nivelPermissao.enumValues
export type Nivel = (typeof NIVEIS)[number]
export const nivel = z.enum(NIVEIS)

export const ROTULO_DA_AREA: Readonly<Record<Area, string>> = {
  semestres: "Semestres",
  cadastros: "Cadastros",
  vistoria: "Vistoria",
  horario_oficial: "Horário oficial",
  alocacao: "Alocação",
  disponibilidade_e_reservas: "Disponibilidade e reservas",
  mapa_de_salas: "Mapa de salas",
  administracao: "Administração",
}

export const ROTULO_DO_NIVEL: Readonly<Record<Nivel, string>> = {
  sem_acesso: "Sem acesso",
  consultar: "Consultar",
  consultar_e_alterar: "Consultar e alterar",
}

/** Nível de cada área para quem entrou. */
export type Permissoes = Record<Area, Nivel>
