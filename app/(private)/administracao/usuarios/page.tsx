import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

export default function UsuariosPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Usuários e papéis</h1>
    </div>
  )
}
