import type { Metadata } from "next"
import { cn } from "cn"

import { Card, CardContent } from "@/components/ui/card"
import { BrandLockup } from "@/components/layout/brand-lockup"

import { LoginForm } from "./login-form"

export const metadata: Metadata = {
  title: "Entrar",
}

const MINI_MAP = ["ggtlgw", "tgwlgt", "wglgtw", "ggtlwg"]

const MINI_MAP_STYLES = {
  g: "bg-brand-tile/50",
  t: "bg-grid-afternoon/90",
  l: "bg-grid-night/90",
  w: "bg-card/90",
} as const


export default function LoginPage() {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <aside className="bg-brand-hero hidden lg:flex lg:flex-col lg:justify-between lg:p-14">
        <BrandLockup />

        <div>
          <h1 className="max-w-[350px] text-[34px] leading-tight font-semibold text-primary-foreground">
            Mapeamento, alocação e reserva das salas do campus
          </h1>
          <p className="mt-3 max-w-[385px] text-sm leading-5 text-brand-on-dark-soft">
            Monte o mapa de salas do semestre a partir do horário oficial,
            encontre salas livres e registre reservas sem planilhas paralelas.
          </p>
        </div>

        <div aria-hidden="true" className="grid w-[360px] grid-cols-6 gap-1.5">
          {MINI_MAP.flatMap((row, rowIndex) =>
            [...row].map((tile, columnIndex) => (
              <div
                key={`${rowIndex}-${columnIndex}`}
                className={cn(
                  "h-[34px] w-[55px] rounded-sm",
                  MINI_MAP_STYLES[tile as keyof typeof MINI_MAP_STYLES],
                )}
              />
            )),
          )}
        </div>
      </aside>

      <main className="flex flex-col items-center justify-center bg-card px-4 py-8 max-lg:bg-brand-hero lg:px-6 lg:py-10">
        <BrandLockup className="mb-6 lg:hidden" />
        
        <Card className="w-full max-w-[428px] lg:rounded-none lg:border-0 lg:bg-transparent lg:py-0 lg:shadow-none">
          <CardContent className="lg:px-0">
            <LoginForm />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
