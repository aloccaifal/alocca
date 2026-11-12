import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Reservas",
}

export default function ReservasPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Reservas</h1>
    </div>
  )
}
