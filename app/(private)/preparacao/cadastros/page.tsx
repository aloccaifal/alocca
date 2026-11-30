import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { RegistryPanel } from "@/components/registry/registry-panel"
import { explicacoesCadastro } from "@/components/registry/registry-data"
import type { AcoesDeSalas } from "@/components/registry/acoes-de-salas"
import {
  alterarSalaAction,
  desativarSalaAction,
  encerrarIndisponibilidadeAction,
  excluirBlocoAction,
  incluirBlocoAction,
  incluirSalaAction,
  marcarIndisponibilidadeAction,
  previaDaIndisponibilidadeAction,
  vistoriasDaSalaAction,
  historicoDaSalaAction,
  reativarSalaAction,
  renomearBlocoAction,
} from "@/lib/salas/actions"
import {
  alterarCursoAction,
  desativarCursoAction,
  devolverItemAoFormularioAction,
  importarAction,
  incluirCursoAction,
  incluirDisciplinaForaAction,
  incluirItemVistoriaAction,
  previaDaImportacaoAction,
  reativarCursoAction,
  removerDisciplinaForaAction,
  renomearItemVistoriaAction,
  salvarFaixasPadraoAction,
  tirarItemDoFormularioAction,
} from "@/lib/cadastros/actions"
import { lerCadastrosGerais } from "@/lib/cadastros/dados"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { lerSemestreDaTela } from "@/lib/server/contexto"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"

const acoes: AcoesDeSalas = {
  incluirSala: incluirSalaAction,
  alterarSala: alterarSalaAction,
  desativarSala: desativarSalaAction,
  reativarSala: reativarSalaAction,
  incluirBloco: incluirBlocoAction,
  renomearBloco: renomearBlocoAction,
  excluirBloco: excluirBlocoAction,
  marcarIndisponibilidade: marcarIndisponibilidadeAction,
  encerrarIndisponibilidade: encerrarIndisponibilidadeAction,
  previaDaIndisponibilidade: previaDaIndisponibilidadeAction,
  vistoriasDaSala: vistoriasDaSalaAction,
  historicoDaSala: historicoDaSalaAction,
}

const acoesGerais = {
  cursos: { incluir: incluirCursoAction, alterar: alterarCursoAction, desativar: desativarCursoAction, reativar: reativarCursoAction },
  faixas: { salvarFaixasPadrao: salvarFaixasPadraoAction },
  fora: { incluir: incluirDisciplinaForaAction, remover: removerDisciplinaForaAction },
  catalogo: {
    incluir: incluirItemVistoriaAction,
    renomear: renomearItemVistoriaAction,
    tirar: tirarItemDoFormularioAction,
    devolver: devolverItemAoFormularioAction,
  },
  importacao: { previa: previaDaImportacaoAction, importar: importarAction },
}

export const metadata: Metadata = {
  title: "Cadastros",
}

export default function RegistryPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Cadastros
            <InfoNote assunto="cadastros" texto={explicacoesCadastro.salas} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Dados de base do campus usados na alocação e nas reservas.
          </p>
        </div>
      </div>

      {/* O searchParams e o banco só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando os cadastros…</p>}>
        <PainelDeCadastros searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function PainelDeCadastros({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams
  // As três leituras não dependem uma da outra: vão juntas, e cada uma trata a própria falha.
  const [salas, semestre, cadastrosGerais] = await Promise.all([
    seDer(lerCadastroDeSalas),
    seDer(lerSemestreDaTela),
    seDer(lerCadastrosGerais),
  ])

  const dados = salas.ok ? salas.valor : { salas: [], blocos: [] }
  const erroDeLeitura = salas.ok ? undefined : paraResultado(salas.erro).motivo
  // Sem semestre de trabalho, os cadastros abrem do mesmo jeito; só a janela da indisponibilidade fica sem limite.
  const periodo = semestre.ok ? { inicio: semestre.valor.inicio, fim: semestre.valor.fim, hoje: hoje() } : null
  // Cursos, faixas, disciplinas fora e catálogo: uma falha do banco aqui não derruba as salas.
  const gerais: Awaited<ReturnType<typeof lerCadastrosGerais>> = cadastrosGerais.ok
    ? cadastrosGerais.valor
    : { cursos: null, faixas: null, disciplinasFora: null, itensVistoria: null }
  const erroDosGerais = cadastrosGerais.ok ? undefined : paraResultado(cadastrosGerais.erro).motivo
  return (
    <RegistryPanel
      abaInicial={aba}
      salas={dados.salas}
      blocos={dados.blocos}
      acoes={acoes}
      erroDeLeitura={erroDeLeitura}
      periodo={periodo}
      gerais={gerais}
      erroDosGerais={erroDosGerais}
      acoesGerais={acoesGerais}
    />
  )
}

/** A leitura com o erro devolvido, para as leituras irem juntas. O redirect e o notFound seguem lançando. */
async function seDer<T>(ler: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; erro: unknown }> {
  try {
    return { ok: true, valor: await ler() }
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return { ok: false, erro }
  }
}
