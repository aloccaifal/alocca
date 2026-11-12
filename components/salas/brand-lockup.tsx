import { cn } from "cn"

function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.83333}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3.66667 19.25V5.04167L11 2.75L18.3333 5.04167V19.25" />
      <path d="M2.29167 19.25H19.7083" />
      <path d="M8.25 19.25V14.6667H13.75V19.25" />
      <path d="M7.79167 7.79167H9.62501M12.375 7.79167H14.2083M7.79167 11H9.62501M12.375 11H14.2083" />
    </svg>
  )
}

/**
 * Marca do sistema: logo em bg-ring + nome + linha D.A.A. Usada no painel do
 * login e no topo da sidebar, onde o fundo também é escuro (Figma 108:8 / 107:2).
 */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="grid size-[38px] shrink-0 place-items-center rounded-lg bg-ring">
        <LogoMark className="size-[22px] text-primary-foreground" />
      </div>
      <div className="flex flex-col">
        <p className="text-[15px] font-semibold text-primary-foreground">
          Sistema de Salas
        </p>
        <p className="text-xs text-sidebar-muted">D.A.A · IFAL Campus Maceió</p>
      </div>
    </div>
  )
}
