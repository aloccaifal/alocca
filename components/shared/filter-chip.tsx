import { cn } from "cn";

export function FilterChip({
  rotulo,
  quantidade,
  ativo,
  onClick,
}: {
  rotulo: string;

  quantidade?: number;
  ativo: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors",
        ativo
          ? "border-primary/35 bg-accent text-accent-foreground"
          : "border-border bg-background text-foreground shadow-xs hover:bg-muted",
      )}
    >
      {rotulo}
      {quantidade === undefined ? null : (
        <b
          className={cn(
            "font-semibold tabular-nums",
            ativo ? "text-accent-foreground" : "text-muted-foreground",
          )}
        >
          {quantidade}
        </b>
      )}
    </button>
  );
}
