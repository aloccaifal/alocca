import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Mapa de salas",
}

export default function MapaSalasPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Mapa de salas</h1>
    </div>
  )
}
