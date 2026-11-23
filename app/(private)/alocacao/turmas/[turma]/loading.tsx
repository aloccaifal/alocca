/** A turma vem do banco na requisição; enquanto isso, a página diz o que está fazendo. */
export default function CarregandoTurma() {
  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <p className="text-sm text-muted-foreground">Carregando a turma…</p>
    </div>
  )
}
