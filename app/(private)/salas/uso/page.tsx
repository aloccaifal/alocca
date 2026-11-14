import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Uso e aproveitamento",
}

export default function UsagePage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Uso e aproveitamento</h1>
    </div>
  )
}
