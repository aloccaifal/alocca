import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Início",
}

export default function InicioPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Início</h1>
    </div>
  )
}
