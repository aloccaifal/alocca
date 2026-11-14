import type { LucideIcon } from "lucide-react";
import { CircleCheck } from "lucide-react";

/**
 * Estado vazio de tabela e lista: o ícone, o que não existe e o que fazer para
 * existir. Toda tabela vazia do sistema é este bloco — nunca uma frase solta no
 * meio do card.
 */
export function EmptyState({
  titulo,
  texto,
  icone: Icone = CircleCheck,
}: {
  titulo: string;
  texto: string;
  icone?: LucideIcon;
}) {
  return (
    <div className="grid justify-items-center gap-1.5 px-5 py-9 text-center">
      <Icone className="size-[34px] text-muted-foreground" aria-hidden />
      <b className="text-base font-medium text-foreground">{titulo}</b>
      <span className="text-sm text-muted-foreground">{texto}</span>
    </div>
  );
}
