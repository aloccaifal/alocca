"use client"

import { useState, useTransition } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"

import { authCliente } from "@/lib/auth-client"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Input } from "@/components/ui/input"

/** O erro que o Better Auth devolve na entrada. */
interface ErroDeEntrada {
  status: number
  message?: string
}

/** Mensagem para quem tentou entrar. A do usuário inativo (403) vem pronta do servidor (RN46). */
export function mensagemDeEntrada(erro: ErroDeEntrada) {
  if (erro.status === 401) return "Usuário ou senha incorretos."
  if (erro.status === 403 && erro.message) return erro.message
  if (erro.status === 429) return "Muitas tentativas seguidas. Espere um minuto e tente de novo."
  return "Não foi possível entrar agora. Tente de novo em instantes."
}

/**
 * Para onde ir depois de entrar: a página pedida antes do login, só se for do
 * próprio sistema. O destino é interpretado como URL contra a origem atual,
 * porque o navegador lê `/\exemplo.com` e `/<tab>/exemplo.com` como outro site.
 *
 * O caminho que sai da normalização é conferido de novo: `/.//exemplo.com`
 * vira `//exemplo.com`, que o roteador também lê como outro site.
 */
export function destinoDepoisDeEntrar(de: string | null, origem: string) {
  if (!de?.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(de)) return "/"
  try {
    const url = new URL(de, origem)
    const caminho = url.pathname + url.search + url.hash
    const doSistema =
      url.origin === origem && !caminho.startsWith("//") && new URL(caminho, origem).origin === origem
    return doSistema ? caminho : "/"
  } catch {
    return "/"
  }
}

const SEM_CONEXAO = "Não foi possível falar com o servidor. Confira a conexão e tente de novo."

export function LoginForm() {
  const router = useRouter()
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, startTransition] = useTransition()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const dados = new FormData(event.currentTarget)
    const usuario = String(dados.get("usuario") ?? "").trim()
    const senha = String(dados.get("senha") ?? "")
    setErro(null)

    startTransition(async () => {
      try {
        // Com @, entra pelo e-mail; sem, pelo login.
        const { error } = usuario.includes("@")
          ? await authCliente.signIn.email({ email: usuario, password: senha })
          : await authCliente.signIn.username({ username: usuario, password: senha })
        if (error) {
          setErro(mensagemDeEntrada(error))
          return
        }
      } catch {
        // Sem rede, o pedido falha em vez de devolver { error }.
        setErro(SEM_CONEXAO)
        return
      }
      const de = new URLSearchParams(window.location.search).get("de")
      router.replace(destinoDepoisDeEntrar(de, window.location.origin))
      router.refresh()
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
          placeholder="Login ou e-mail"
          autoComplete="username"
          className="bg-background"
          required
        />
      </Field>

      <Field className="gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="senha">Senha</FieldLabel>
        </div>

        <InputGroup className="bg-background">
          <InputGroupInput
            id="senha"
            name="senha"
            placeholder="Senha"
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
        {/* O sistema não envia e-mail: a senha nova sai do administrador, em Usuários e papéis. */}
        <p className="w-full text-right text-[13px] text-muted-foreground">
          Esqueceu a senha? Peça uma nova ao administrador do sistema.
        </p>
      </Field>

      {erro ? (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={enviando}>
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        Entrar
      </Button>

     
    </form>
  )
}
