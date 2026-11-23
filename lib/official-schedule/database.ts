import { banco } from "@aloca/database"
import { readOfficialSchedule, listScheduleVersions, recordOfficialImport } from "@/packages/database/src/schedule"

/**
 * O horário oficial no banco, para a rota `api/horario-oficial/versao`. As telas não importam o
 * banco (eslint, arquitetura A2); até existir o serviço do horário em `@aloca/services`, o acesso
 * fica aqui em `lib/`, ao lado da sessão.
 */
export function saveImport(
  userId: number,
  payload: Parameters<typeof recordOfficialImport>[2],
) {
  return recordOfficialImport(banco(), userId, payload)
}

export async function latestSchedule(semester: Parameters<typeof readOfficialSchedule>[1]) {
  const [schedule, versions] = await Promise.all([
    readOfficialSchedule(banco(), semester),
    listScheduleVersions(banco(), semester),
  ])
  return { schedule, versions }
}
