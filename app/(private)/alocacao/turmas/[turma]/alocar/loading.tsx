/**
 * A fronteira de Suspense da alocação. Vindo da página da turma, a navegação só redesenha o que está
 * abaixo de `[turma]`, e o `loading.tsx` de lá fica de fora: sem este, a tela travava até a turma e
 * as sugestões chegarem (validação de navegação instantânea do Next).
 */
export default function CarregandoAlocacao() {
  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <p className="text-sm text-muted-foreground">Carregando as salas para a turma…</p>
    </div>
  )
}
