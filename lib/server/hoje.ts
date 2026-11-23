import "server-only"

import { FUSO } from "@aloca/database"

/** Hoje no fuso do campus, como `aaaa-mm-dd`: perto da meia-noite, a data do servidor (UTC) já seria a do dia seguinte. */
export function hoje(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora)
}
