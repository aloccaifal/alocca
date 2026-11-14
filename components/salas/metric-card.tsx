import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { InfoNote } from "@/components/salas/info-note";
import { cn } from "cn";

/**
 * O cartão de número do topo das telas: um ícone, o valor e o que o valor
 * significa. Quando o número leva a uma tela, o cartão inteiro é o link — é
 * assim que se chega à lista que ele resume.
 */
export function MetricCard({
  valor,
  rotulo,
  assunto,
  explicacao,
  icone: Icone,
  tom = "neutro",
  href,
}: {
  valor: string | number;
  rotulo: string;
  /** O que o número é, no "(i)": "taxa de uso". */
  assunto: string;
  explicacao: string;
  icone: LucideIcon;
  tom?: "neutro" | "atencao" | "alerta";
  href?: string;
}) {
  const conteudo = (
    <>
      <span
        aria-hidden
        className={cn(
          "col-span-1 row-span-2 grid size-10 place-items-center rounded-[10px]",
          tom === "alerta"
            ? "bg-destructive-bg text-destructive"
            : tom === "atencao"
              ? "bg-warning-bg text-warning"
              : "bg-success-bg text-success",
        )}
      >
        <Icone className="size-5" />
      </span>
      <span className="text-[26px] leading-[1.15] font-semibold tabular-nums text-foreground">
        {valor}
      </span>
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {rotulo}
        <InfoNote assunto={assunto} texto={explicacao} />
      </span>
    </>
  )

  const classe =
    "grid grid-cols-[40px_minmax(0,1fr)] gap-x-3.5 gap-y-1 rounded-xl border bg-card px-[18px] py-4 shadow-sm transition-colors"

  if (!href) {
    return <div className={classe}>{conteudo}</div>
  }

  return (
    <Link href={href} className={cn(classe, "hover:border-primary/40")}>
      {conteudo}
    </Link>
  )
}
