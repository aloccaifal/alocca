import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Vistoria",
}

export default function InspectionPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Vistoria</h1>
    </div>
  )
}
