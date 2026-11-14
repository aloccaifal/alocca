import type { ReactNode } from "react"
import { AlertTriangle, Check, Info, ShieldAlert } from "lucide-react"
import { cn } from "cn"

/**
 * Aviso de consequência — o que a ação faz, não o que a tela mostra. Quatro
 * graus: o que impede, o que exige atenção, o que informa, o que está certo.
 */
export function Notice({
  tom,
  titulo,
  children,
}: {
  tom: "critico" | "atencao" | "info" | "ok"
  titulo?: string
  children: ReactNode
}) {
  const tons = {
    critico: "border-destructive-border bg-destructive-bg text-destructive",
    atencao: "border-warning-border bg-warning-bg text-warning",
    info: "border-info-border bg-info-bg text-info",
    ok: "border-success-border bg-success-bg text-success",
  }
  const Icone =
    tom === "ok"
      ? Check
      : tom === "info"
        ? Info
        : tom === "critico"
          ? ShieldAlert
          : AlertTriangle
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-[10px] border px-4 py-3 text-sm",
        tons[tom],
      )}
    >
      <Icone className="mt-0.5 size-[18px] shrink-0" aria-hidden />
      <div className="grid gap-0.5">
        {titulo ? <b className="font-semibold">{titulo}</b> : null}
        <span>{children}</span>
      </div>
    </div>
  )
}
