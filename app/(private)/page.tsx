import type { Metadata } from "next"

import { Home } from "@/components/home/home"
import { usuario } from "@/components/layout/header-data"

export const metadata: Metadata = {
  title: "Início",
}

export default function HomePage() {
  return <Home nome={usuario.nome} />
}
