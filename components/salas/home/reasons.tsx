import { cn } from "cn"

import { motivos } from "@/components/salas/home-data"

import { tomBorda, tomNumero } from "./tone"

/**
 * Contagem por motivo. São itens de lista, não botões: cada motivo teria uma
 * rota de filtro, e nenhuma delas existe ainda — então nada aqui finge ser
 * clicável.
 */
export function Reasons() {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {motivos.map((motivo) => (
        <li
          key={motivo.rotulo}
          className={cn(
            "flex w-[97px] shrink-0 flex-col gap-1.5 rounded-[10px] border border-l-4 bg-card px-2.5 py-2",
            tomBorda[motivo.tom],
          )}
        >
          <span
            className={cn(
              "text-[22px] leading-[22px] font-bold",
              tomNumero[motivo.tom],
            )}
          >
            {motivo.quantidade}
          </span>
          <span className="text-[12.5px] leading-4 font-semibold break-words text-foreground">
            {motivo.rotulo}
          </span>
        </li>
      ))}
    </ul>
  )
}
