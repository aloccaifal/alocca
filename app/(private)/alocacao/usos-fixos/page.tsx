import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Usos fixos e destinações",
}

export default function FixedUsesPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Usos fixos e destinações</h1>
    </div>
  )
}
