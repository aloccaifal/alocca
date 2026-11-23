import { Building2 } from "lucide-react"

import { blocos, type Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma } from "../classes/classes-data"
import { dias } from "../classes/detail-data"
import { linhasDaPlaca, rotuloDoIntervalo } from "./sign-logic"

function descricaoDaSala(sala: Sala): string {
  const partes = [blocos[sala.bloco] ?? sala.bloco, sala.andar]
  if (sala.tipo === "Laboratório") partes.push("Laboratório")
  if (sala.cadeiras != null) partes.push(`${sala.cadeiras} cadeiras`)
  return partes.filter(Boolean).join(" · ")
}

export function PlacaDaSala({
  sala,
  turmas,
  encaixes,
  semestre,
  versao,
  data,
}: {
  sala: Sala
  turmas: Turma[]
  encaixes: Record<string, string>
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
          <h3 className="placa-de-titulo">{sala.codigo}</h3>
          <p>{descricaoDaSala(sala)}</p>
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
            {dias.map((dia) => (
              <th key={dia}>{dia}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordemTurno.map((turno, indiceTurno) => (
            <FragmentoDeTurno
              key={turno}
              turno={turno}
              intervalo={
                indiceTurno > 0 ? rotuloDoIntervalo(ordemTurno[indiceTurno - 1], turno) : null
              }
              linhas={linhasDaPlaca({ sala, turno, turmas, encaixes })}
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
  turno,
  intervalo,
  linhas,
}: {
  turno: string
  intervalo: string | null
  linhas: ReturnType<typeof linhasDaPlaca>
}) {
  return (
    <>
      {intervalo ? (
        <tr className="placa-de-intervalo">
          <td colSpan={7}>
            <span>{intervalo}</span>
          </td>
        </tr>
      ) : null}
      {linhas.map((linha) => (
        <tr key={`${turno}-${linha.periodo}`}>
          {linha.periodo === 1 ? (
            <th className="placa-de-turno" rowSpan={linhas.length}>
              <span>{turno}</span>
            </th>
          ) : null}
          <th className="placa-de-hora">
            <b>{linha.periodo}ª</b>
            {linha.inicio}
            <br />
            {linha.fim}
          </th>
          {linha.celulas.map((celula, dia) => {
            if (celula === null) return null
            const span = celula.tipo === "bloco" && celula.celula.span > 1 ? celula.celula.span : undefined
            if (celula.tipo === "livre") {
              return <td key={dia} className="placa-de-livre" rowSpan={span} />
            }
            const { disciplina, docente, sub, fixo } = celula.celula
            return (
              <td key={dia} rowSpan={span}>
                <div className={fixo ? "placa-de-bloco placa-de-fixo" : "placa-de-bloco"}>
                  <b>{disciplina}</b>
                  {docente ? <span>{docente}</span> : null}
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
