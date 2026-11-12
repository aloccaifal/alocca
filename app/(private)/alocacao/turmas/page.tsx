import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Turmas",
}

export default function TurmasPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Turmas</h1>
    </div>
  )
}
