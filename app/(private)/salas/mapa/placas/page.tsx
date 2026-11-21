import type { Metadata } from "next"

import { PlacasRota } from "@/components/room-map/signs-route"

export const metadata: Metadata = {
  title: "Placas das salas",
}

export default function PlacasPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <PlacasRota />
    </div>
  )
}
