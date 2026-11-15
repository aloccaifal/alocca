"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authCliente } from "@/lib/auth-cliente"

/** O mínimo do Better Auth (TAMANHO_MINIMO_DA_SENHA, em @aloca/banco/autenticacao). */
const MINIMO = 8

type Aviso = { tipo: "erro" | "ok"; texto: string }

/** Confere a senha nova antes de enviar. Devolve a mensagem do problema, ou null. */
export function problemaNaSenhaNova(nova: string, confirmacao: string) {
  if (nova.length < MINIMO) return `A senha nova precisa ter pelo menos ${MINIMO} caracteres.`
  if (nova !== confirmacao) return "A confirmação não é igual à senha nova."
  return null
}

/** Troca a própria senha pelo Better Auth. As outras sessões do usuário são encerradas. */
export function TrocarSenhaForm() {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [enviando, startTransition] = useTransition()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formulario = event.currentTarget
    const dados = new FormData(formulario)
    const atual = String(dados.get("senhaAtual") ?? "")
    const nova = String(dados.get("senhaNova") ?? "")
    const problema = problemaNaSenhaNova(nova, String(dados.get("confirmacao") ?? ""))
    if (problema) {
      setAviso({ tipo: "erro", texto: problema })
      return
    }
    setAviso(null)

    startTransition(async () => {
      const { error } = await authCliente.changePassword({
        currentPassword: atual,
        newPassword: nova,
        revokeOtherSessions: true,
      })
      if (error) {
        setAviso({
          tipo: "erro",
          texto: error.status === 400 ? "A senha atual não confere." : "Não foi possível trocar a senha agora. Tente de novo.",
        })
        return
      }
      formulario.reset()
      setAviso({ tipo: "ok", texto: "Senha trocada. As outras sessões abertas com a sua conta foram encerradas." })
    })
  }

  return (
    <form aria-label="Trocar senha" className="flex max-w-[380px] flex-col gap-4" onSubmit={handleSubmit}>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="senhaAtual">Senha atual</FieldLabel>
        <Input id="senhaAtual" name="senhaAtual" type="password" autoComplete="current-password" required />
      </Field>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="senhaNova">Senha nova</FieldLabel>
        <Input id="senhaNova" name="senhaNova" type="password" autoComplete="new-password" minLength={MINIMO} required />
      </Field>
      <Field className="gap-1.5">
        <FieldLabel htmlFor="confirmacao">Confirme a senha nova</FieldLabel>
        <Input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required />
      </Field>

      {aviso ? (
        <p role={aviso.tipo === "erro" ? "alert" : "status"} className={aviso.tipo === "erro" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {aviso.texto}
        </p>
      ) : null}

      <Button type="submit" className="self-start" disabled={enviando}>
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        Trocar senha
      </Button>
    </form>
  )
}
