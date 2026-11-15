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
    critico: "border-destructive-border bg-card text-destructive",
    atencao: "border-warning-border bg-warning-bg text-[#6B4100]",
    info: "border-info-border bg-info-bg text-[#18497F]",
    ok: "border-success-border bg-success-bg text-[#14512F]",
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
      <Icone className="mt-[3px] size-4 shrink-0" aria-hidden />
      <div className="grid gap-0.5">
        {titulo ? <b className="font-medium">{titulo}</b> : null}
        <span>{children}</span>
      </div>
    </div>
  )
}
