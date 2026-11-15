import { cn } from "cn";

export function WizardSteps({
  etapas,
  atual,
}: {
  etapas: string[];

  atual: number;
}) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {etapas.map((rotulo, i) => {
        const feito = i < atual;
        const corrente = i === atual;

        return (
          <li
            key={rotulo}
            aria-current={corrente ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 text-sm font-medium",
              corrente ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {i > 0 ? <span aria-hidden className="h-px w-6 bg-border" /> : null}
            <span
              aria-hidden
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full text-xs tabular-nums",
                feito || corrente
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            {rotulo}
          </li>
        );
      })}
    </ol>
  );
}
