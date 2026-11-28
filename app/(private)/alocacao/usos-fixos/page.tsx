import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import type { AcoesDeUsos } from "@/components/uses/acoes"
import { type DadosDosUsos, FixedUsesPanel } from "@/components/uses/uses-panel"
import { importarAction, previaDaImportacaoAction } from "@/lib/cadastros/actions"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { paraResultado } from "@/lib/server/resultado"
import { lerCursos, lerTurnos } from "@/lib/turmas/dados"
import { destinarSalaAction, registrarUsoFixoAction, removerDestinacaoAction, removerUsoFixoAction } from "@/lib/usos/actions"
import { lerUsosEDestinacoes } from "@/lib/usos/dados"

export const metadata: Metadata = {
  title: "Usos fixos e destinações",
}

const acoes: AcoesDeUsos = {
  registrarUso: registrarUsoFixoAction,
  destinar: destinarSalaAction,
  removerUso: removerUsoFixoAction,
  removerDestinacao: removerDestinacaoAction,
  importacao: { previa: previaDaImportacaoAction, importar: importarAction },
}

export default function FixedUsesPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Usos fixos e destinações
          </h1>
          <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
            Turnos inteiros de salas reservados no semestre. Saem das sugestões de
            alocação.
          </p>
        </div>
      </div>

      {/* O banco só responde na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando os usos fixos…</p>}>
        <Usos />
      </Suspense>
    </div>
  )
}

async function Usos() {
  let dados: DadosDosUsos
  try {
    const [{ semestreId, usos, destinacoes }, { salas }, cursos, turnos] = await Promise.all([lerUsosEDestinacoes(), lerCadastroDeSalas(), lerCursos(), lerTurnos()])
    const ativas = salas.filter((s) => s.situacao !== "desativada").map(({ id, codigo, bloco }) => ({ id, codigo, bloco }))
    dados = { semestreId, usos, destinacoes, salas: ativas, cursos, turnos }
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return <FixedUsesPanel dados={{ semestreId: null, usos: [], destinacoes: [], salas: [], cursos: [], turnos: [] }} acoes={acoes} erroDeLeitura={paraResultado(erro).motivo} />
  }
  return <FixedUsesPanel dados={dados} acoes={acoes} />
}
