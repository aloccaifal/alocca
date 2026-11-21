import { getSessionCookie } from "better-auth/cookies"
import { type NextRequest, NextResponse } from "next/server"

/** Páginas abertas a quem não entrou. */
const PUBLICAS = ["/login", "/recuperar-senha"]

/**
 * Conferência rápida antes de cada página: quem não tem o cookie da sessão vai
 * para o login, com a página pedida em `?de=`, para voltar a ela depois.
 *
 * Só olha se o cookie existe, sem ir ao banco, como recomenda a documentação
 * do Next. A conferência de verdade (sessão válida e usuário ativo) é a do
 * `usuarioAtual()`, em lib/session.ts. Por isso este arquivo não manda quem tem
 * cookie para fora do login: com um cookie vencido, isso daria um laço.
 */
export function proxy(requisicao: NextRequest) {
  const { pathname, search } = requisicao.nextUrl
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (publica || getSessionCookie(requisicao)) return NextResponse.next()

  const login = new URL("/login", requisicao.url)
  if (pathname !== "/") login.searchParams.set("de", pathname + search)
  return NextResponse.redirect(login)
}

export const config = {
  // Fora: a rota do Better Auth, os arquivos do Next e as imagens públicas.
  matcher: ["/((?!api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:png|svg|jpg|jpeg|webp|ico)$).*)"],
}
