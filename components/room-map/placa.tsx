import { Building2 } from "lucide-react"

import { blocos, type Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma } from "../classes/classes-data"
import { dias } from "../classes/detail-data"
import { linhasDaPlaca } from "./placa-logica"

function descricaoDaSala(sala: Sala): string {
  const partes = [blocos[sala.bloco] ?? sala.bloco]
  if (sala.andar) partes.push(String(sala.andar))
  if (sala.tipo === "Laboratório") partes.push("Laboratório")
  if (sala.cadeiras) partes.push(`${sala.cadeiras} cadeiras`)
  return partes.filter(Boolean).join(" · ")
}

export function PlacaDaSala({
  sala,
  turmas,
  encaixes,
  semestre,
  anoLetivo,
  versao,
  data,
}: {
  sala: Sala
  turmas: Turma[]
  encaixes: Record<string, string>
  semestre: string
  anoLetivo: string
  versao: number
  data: string
}) {
  return (
    <article className="mx-auto w-full max-w-[1080px] border border-black bg-white p-6 text-black">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center border border-black">
            <Building2 className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase">IFAL · Campus Maceió</p>
            <h3 className="text-[26px] font-semibold leading-tight">{sala.codigo}</h3>
            <p className="text-[11px]">{descricaoDaSala(sala)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase">Semestre</p>
          <p className="text-lg font-semibold">{semestre}</p>
          <p className="text-[10px]">ano letivo {anoLetivo}</p>
        </div>
      </header>

      <table className="mt-3 w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th colSpan={2} className="w-[110px] border border-black bg-neutral-100 p-1">
              <span className="sr-only">Horário</span>
            </th>
            {dias.map((dia) => (
              <th key={dia} className="border border-black bg-neutral-100 px-2 py-1 text-center">
                {dia}
              </th>
            ))}
          </tr>
        </thead>
        {ordemTurno.map((turno, indice) => {
          const linhas = linhasDaPlaca({ sala, turno, turmas, encaixes })
          return (
            <tbody key={turno}>
              {indice > 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-black bg-neutral-100 px-2 py-0.5 text-center text-[10px] uppercase"
                  >
                    Intervalo entre turnos
                  </td>
                </tr>
              ) : null}
              {linhas.map((linha) => (
                <tr key={linha.periodo}>
                  {linha.periodo === 1 ? (
                    <th
                      rowSpan={linhas.length}
                      className="w-6 border border-black bg-neutral-100 px-1 align-middle"
                    >
                      <span className="text-[10px] font-semibold">{turno}</span>
                    </th>
                  ) : null}
                  <th className="w-[64px] border border-black px-1 py-1 text-left font-normal">
                    <span className="block text-[10px] font-semibold">{linha.periodo}ª</span>
                    <span className="block text-[10px]">{linha.horario}</span>
                  </th>
                  {linha.celulas.map((celula, dia) =>
                    celula ? (
                      <td
                        key={dia}
                        rowSpan={celula.span > 1 ? celula.span : undefined}
                        className="border border-black p-1 align-top"
                      >
                        <span className="block text-[11px] font-semibold">{celula.disciplina}</span>
                        {celula.docente ? (
                          <span className="block text-[10px]">{celula.docente}</span>
                        ) : null}
                        <span className="block text-[9px]">{celula.sub}</span>
                      </td>
                    ) : null,
                  )}
                </tr>
              ))}
            </tbody>
          )
        })}
      </table>

      <footer className="mt-3 flex flex-wrap items-end justify-between gap-2 border-t-2 border-black pt-2 text-[10px]">
        <span>
          Gerada em {data} · mapa de salas, versão {versao}
        </span>
        <span className="flex items-center gap-1">
          <Building2 className="size-3" aria-hidden />
          Sistema de Salas · D.A.A
        </span>
      </footer>
    </article>
  )
}
