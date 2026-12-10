"use client";

import { useState } from "react";
import type { cadastros, importacao, vistoria } from "@aloca/contracts";

import { type AcoesDaImportacao, ServiceImportDialog } from "@/components/import/service-import-dialog";
import { Notice } from "@/components/shared/notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { AcoesDeSalas } from "./acoes-de-salas";
import { BlocksTab } from "./blocks-tab";
import { type AcoesDoCatalogo, CatalogTab } from "./catalog-tab";
import { type AcoesDeCursos, CoursesTab } from "./courses-tab";
import { type AcoesDeDisciplinasFora, OutOfClassTab } from "./out-of-class-tab";
import { type PeriodoDaIndisponibilidade, RoomsTab } from "./rooms-tab";
import { type AcoesDeFaixas, SlotsTab } from "./slots-tab";

type Aba = "salas" | "blocos" | "cursos" | "faixas" | "fora" | "catalogo";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "salas", rotulo: "Salas" },
  { valor: "blocos", rotulo: "Blocos" },
  { valor: "cursos", rotulo: "Cursos" },
  { valor: "faixas", rotulo: "Turnos e faixas de horário" },
  { valor: "fora", rotulo: "Disciplinas fora da sala" },
  { valor: "catalogo", rotulo: "Catálogo de vistoria" },
];

/** O que a página leu do banco para as abas além de salas e blocos; `null` é a parte sem permissão. */
export type CadastrosGerais = {
  cursos: { itens: cadastros.CursoDaLista[]; turmasPorCurso: Record<number, number> } | null;
  faixas: cadastros.TurnoComFaixas[] | null;
  disciplinasFora: cadastros.DisciplinaForaDaSala[] | null;
  itensVistoria: vistoria.ItemDoCatalogo[] | null;
};

export type AcoesGerais = {
  cursos: AcoesDeCursos;
  faixas: AcoesDeFaixas;
  fora: AcoesDeDisciplinasFora;
  catalogo: AcoesDoCatalogo;
  importacao: AcoesDaImportacao;
};

/** Quantas salas têm cada item com defeito na última vistoria, pelo nome do item. */
function salasComDefeito(salas: cadastros.SalaDaLista[]): Record<string, number> {
  const contagem: Record<string, number> = {};
  for (const s of salas) for (const item of s.defeitos) contagem[item] = (contagem[item] ?? 0) + 1;
  return contagem;
}

export function RegistryPanel({
  abaInicial = "salas",
  salas,
  blocos,
  acoes,
  erroDeLeitura,
  periodo = null,
  gerais,
  erroDosGerais,
  acoesGerais,
}: {
  /** Por que as outras abas não vieram do banco (não é falta de permissão). */
  erroDosGerais?: string;
  /** O semestre de trabalho e hoje, para a janela da indisponibilidade. */
  periodo?: PeriodoDaIndisponibilidade | null;
  abaInicial?: string;
  salas: cadastros.SalaDaLista[];
  blocos: cadastros.BlocoDaLista[];
  acoes: AcoesDeSalas;
  /** Por que as salas e os blocos não vieram do banco; as duas abas mostram só isto. */
  erroDeLeitura?: string;
  gerais: CadastrosGerais;
  acoesGerais: AcoesGerais;
}) {
  const [aba, setAba] = useState<Aba>(ABAS.some((a) => a.valor === abaInicial) ? (abaInicial as Aba) : "salas");
  const [importacao, setImportacao] = useState<importacao.CadastroImportavel | null>(null);
  const importar = (cadastro: importacao.CadastroImportavel) => () => setImportacao(cadastro);

  return (
    <>
      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList className="max-w-full justify-start overflow-x-auto">
          {ABAS.map((a) => (
            <TabsTrigger key={a.valor} value={a.valor}>
              {a.rotulo}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="salas">
          {erroDeLeitura ? (
            <ErroDeLeitura mensagem={erroDeLeitura} />
          ) : (
            <RoomsTab salas={salas} blocos={blocos} acoes={acoes} periodo={periodo} onImportar={importar("salas")} />
          )}
        </TabsContent>
        <TabsContent value="blocos">
          {erroDeLeitura ? (
            <ErroDeLeitura mensagem={erroDeLeitura} />
          ) : (
            <BlocksTab blocos={blocos} salas={salas} cursos={gerais.cursos?.itens ?? []} acoes={acoes} onImportar={importar("salas")} />
          )}
        </TabsContent>
        <TabsContent value="cursos">
          {gerais.cursos ? (
            <CoursesTab
              cursos={gerais.cursos.itens}
              turmasPorCurso={gerais.cursos.turmasPorCurso}
              blocos={blocos}
              acoes={acoesGerais.cursos}
              onImportar={importar("cursos")}
            />
          ) : (
            <SemPermissao erro={erroDosGerais} />
          )}
        </TabsContent>
        <TabsContent value="faixas">
          {gerais.faixas ? <SlotsTab turnos={gerais.faixas} acoes={acoesGerais.faixas} /> : <SemPermissao erro={erroDosGerais} />}
        </TabsContent>
        <TabsContent value="fora">
          {gerais.disciplinasFora ? (
            <OutOfClassTab disciplinas={gerais.disciplinasFora} acoes={acoesGerais.fora} onImportar={importar("disciplinas-fora-da-sala")} />
          ) : (
            <SemPermissao erro={erroDosGerais} />
          )}
        </TabsContent>
        <TabsContent value="catalogo">
          {gerais.itensVistoria ? (
            <CatalogTab
              itens={gerais.itensVistoria}
              salasComDefeito={salasComDefeito(salas)}
              acoes={acoesGerais.catalogo}
              onImportar={importar("itens-vistoria")}
            />
          ) : (
            <SemPermissao erro={erroDosGerais} />
          )}
        </TabsContent>
      </Tabs>

      {importacao ? <ServiceImportDialog cadastro={importacao} acoes={acoesGerais.importacao} onFechar={() => setImportacao(null)} /> : null}
    </>
  );
}

function ErroDeLeitura({ mensagem }: { mensagem: string }) {
  return (
    <Notice tom="critico" titulo="Não deu para ler as salas e os blocos.">
      {mensagem}
    </Notice>
  );
}

function SemPermissao({ erro }: { erro?: string }) {
  return (
    <Notice tom={erro ? "critico" : "atencao"} titulo="Esta aba não abriu.">
      {erro ?? "Sem permissão para consultar esta parte dos cadastros."}
    </Notice>
  );
}
