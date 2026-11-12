"use client"

import { useState, useTransition } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Input } from "@/components/ui/input"

/**
 * Formulário de entrada da tela de login (Figma "Entrada", nó 108:2).
 * O envio ainda não autentica: a transição mantém o botão travado enquanto
 * o entrar() do better-auth não chega.
 */
export function LoginForm() {
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [enviando, startTransition] = useTransition()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(() => {
      // TODO(auth): chamar o entrar() do better-auth aqui.
    })
  }

  return (
    <form
      aria-label="Entrar"
      className="mx-auto flex w-full max-w-[380px] flex-col gap-4"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] leading-tight font-semibold">Entrar</h2>
        <p className="text-sm text-muted-foreground">
          Use seu usuário e senha institucionais.
        </p>
      </div>

      <Field className="gap-1.5">
        <FieldLabel htmlFor="usuario">Usuário</FieldLabel>
        <Input
          id="usuario"
          name="usuario"
          type="text"
          placeholder="nome.sobrenome"
          autoComplete="username"
          className="bg-background"
          required
        />
      </Field>

      <Field className="gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="senha">Senha</FieldLabel>
          <Link
            href="/recuperar-senha"
            className="text-[13px] text-primary underline-offset-4 hover:underline"
          >
            Esqueci minha senha
          </Link>
        </div>

        <InputGroup className="bg-background">
          <InputGroupInput
            id="senha"
            name="senha"
            type={mostrarSenha ? "text" : "password"}
            autoComplete="current-password"
            required
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={mostrarSenha}
              onClick={() => setMostrarSenha((v) => !v)}
            >
              {mostrarSenha ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        Entrar
      </Button>

      <p className="text-[12.5px] text-muted-foreground">
        Sem acesso? Fale com o Administrador do sistema (ramal 2130).
      </p>
    </form>
  )
}
