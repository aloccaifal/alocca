import { Building2 } from "lucide-react"
import type { disponibilidade } from "@aloca/contracts"

import { linhasDaPlaca, nomeDoDia, rotuloDoIntervalo } from "./sign-logic"

function descricaoDaSala(grade: disponibilidade.GradeDaSala, blocoNome: string): string {
  const { sala } = grade
  const partes = [blocoNome, sala.andar === 0 ? "Térreo" : `${sala.andar}º andar`]
  if (sala.tipo === "laboratorio") partes.push("Laboratório")
  if (sala.capacidade != null) partes.push(`${sala.capacidade} cadeiras`)
  return partes.join(" · ")
}

/** A placa de uma sala, como sai no PDF: a semana típica dela no semestre (RF068). */
export function PlacaDaSala({
  grade,
  blocoNome,
  semestre,
  versao,
  data,
}: {
  grade: disponibilidade.GradeDaSala
  blocoNome: string
  semestre: string
  /** O número da última versão divulgada do mapa; `null` sem versão. */
  versao: number | null
  data: string
}) {
  return (
    <article className="placa-doc placa-de">
      <header className="placa-de-cab">
        <span className="placa-de-logo">
          <Building2 size={24} aria-hidden />
        </span>
        <div className="placa-de-id">
          <span className="placa-de-inst">IFAL · Campus Maceió</span>
          <h3 className="placa-de-titulo">{grade.sala.codigo}</h3>
          <p>{descricaoDaSala(grade, blocoNome)}</p>
        </div>
        <div className="placa-de-sem">
          <span>Semestre</span>
          <b>{semestre}</b>
        </div>
      </header>

      <table className="placa-de-grade">
        <thead>
          <tr>
            <th className="placa-de-canto" colSpan={2}>
              <span className="sr-only">Horário</span>
            </th>
            {grade.dias.map((dia) => (
              <th key={dia}>{nomeDoDia(dia)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grade.turnos.map((turno, indice) => (
            <FragmentoDeTurno
              key={turno.id}
              nome={turno.nome}
              colunas={grade.dias.length + 2}
              intervalo={indice > 0 ? rotuloDoIntervalo(grade.turnos[indice - 1], turno) : null}
              linhas={linhasDaPlaca(grade, turno)}
            />
          ))}
        </tbody>
      </table>

      <footer className="placa-de-rodape">
        <span>
          Gerada em {data} · mapa de salas, {versao === null ? "sem versão divulgada" : `versão ${versao}`}
        </span>
        <span className="placa-de-marca">
          <Building2 size={14} aria-hidden />
          Sistema de Salas · D.A.A
        </span>
      </footer>
    </article>
  )
}

function FragmentoDeTurno({
  nome,
  colunas,
  intervalo,
  linhas,
}: {
  nome: string
  colunas: number
  intervalo: string | null
  linhas: ReturnType<typeof linhasDaPlaca>
}) {
  return (
    <>
      {intervalo ? (
        <tr className="placa-de-intervalo">
          <td colSpan={colunas}>
            <span>{intervalo}</span>
          </td>
        </tr>
      ) : null}
      {linhas.map((linha, i) => (
        <tr key={`${nome}-${linha.ordem}`}>
          {i === 0 ? (
            <th className="placa-de-turno" rowSpan={linhas.length}>
              <span>{nome}</span>
            </th>
          ) : null}
          <th className="placa-de-hora">
            <b>{linha.ordem}ª</b>
            {linha.inicio}
            <br />
            {linha.fim}
          </th>
          {linha.celulas.map((celula, dia) => {
            if (celula === null) return null
            if (celula.tipo === "livre") return <td key={dia} className="placa-de-livre" />
            const span = celula.celula.span > 1 ? celula.celula.span : undefined
            const { disciplina, sub, fixo } = celula.celula
            // A faixa livre que diz por que a turma da sala não está nela (RF068), mais leve que a aula.
            const classe = celula.tipo === "marca" ? "placa-de-bloco placa-de-ausente" : fixo ? "placa-de-bloco placa-de-fixo" : "placa-de-bloco"
            return (
              <td key={dia} rowSpan={span} className={celula.tipo === "marca" ? "placa-de-livre" : undefined}>
                <div className={classe}>
                  <b>{disciplina}</b>
                  <small>{sub}</small>
                </div>
              </td>
            )
          })}
        </tr>
      ))}
    </>
  )
}
