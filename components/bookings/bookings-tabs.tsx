import Link from "next/link";

import { cn } from "cn";

const ABAS = [
  { href: "/salas/reservas", rotulo: "Reservas" },
  { href: "/salas/reservas/excecoes", rotulo: "Exceções por data" },
] as const;

/** As duas abas da tela de reservas; cada uma é uma rota, com os filtros na própria URL. */
export function BookingsTabs({ atual }: { atual: (typeof ABAS)[number]["href"] }) {
  return (
    <nav aria-label="Reservas e exceções" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
      {ABAS.map((aba) => (
        <Link
          key={aba.href}
          href={aba.href}
          aria-current={aba.href === atual ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground",
            aba.href === atual && "bg-background text-foreground shadow-sm",
          )}
        >
          {aba.rotulo}
        </Link>
      ))}
    </nav>
  );
}
