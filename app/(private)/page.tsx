import type { Metadata } from "next"

import { Inicio } from "@/components/salas/home/inicio"
import { usuario } from "@/components/salas/header-data"

export const metadata: Metadata = {
  title: "Início",
}

export default function InicioPage() {
  return <Inicio nome={usuario.nome} />
}
