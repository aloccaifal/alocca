import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Agenda acadêmica",
}

export default function AcademicCalendarPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Agenda acadêmica</h1>
    </div>
  )
}
