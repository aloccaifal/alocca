import type { Metadata } from "next"

import { Home } from "@/components/salas/home/home"
import { usuario } from "@/components/salas/header-data"

export const metadata: Metadata = {
  title: "Início",
}

export default function HomePage() {
  return <Home nome={usuario.nome} />
}
