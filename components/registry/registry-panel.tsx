"use client";

import { useState } from "react";
import type { cadastros } from "@aloca/contracts";

import { Notice } from "@/components/shared/notice";
import { ImportDialog } from "@/components/import/import-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { BlocksTab } from "./blocks-tab";
import { CatalogTab } from "./catalog-tab";
import { CoursesTab } from "./courses-tab";
import { OutOfClassTab } from "./out-of-class-tab";
import { type PeriodoDaIndisponibilidade, RoomsTab } from "./rooms-tab";
import { SlotsTab } from "./slots-tab";
import { configCatalogo, configCursos, configForaDaSala } from "./import-configs";
import type { AcoesDeSalas } from "./acoes-de-salas";
import { resetarCadastro, useAvisoCadastro } from "./registry-store";

type Aba = "salas" | "blocos" | "cursos" | "faixas" | "fora" | "catalogo";
type Importacao = "cursos" | "catalogo" | "fora";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "salas", rotulo: "Salas" },
  { valor: "blocos", rotulo: "Blocos" },
  { valor: "cursos", rotulo: "Cursos" },
  { valor: "faixas", rotulo: "Turnos e faixas de horário" },
  { valor: "fora", rotulo: "Disciplinas fora da sala" },
  { valor: "catalogo", rotulo: "Catálogo de vistoria" },
];

export function RegistryPanel({
  abaInicial = "salas",
  salas,
  blocos,
  acoes,
  erroDeLeitura,
  periodo = null,
}: {
  /** O semestre de trabalho e hoje, para a janela da indisponibilidade. */
  periodo?: PeriodoDaIndisponibilidade | null;
  abaInicial?: string;
  salas: cadastros.SalaDaLista[];
  blocos: cadastros.BlocoDaLista[];
  acoes: AcoesDeSalas;
  /** Por que as salas e os blocos não vieram do banco; as duas abas mostram só isto. */
  erroDeLeitura?: string;
}) {
  const aviso = useAvisoCadastro();
  const [aba, setAba] = useState<Aba>(
    ABAS.some((a) => a.valor === abaInicial) ? (abaInicial as Aba) : "salas",
  );
  const [importacao, setImportacao] = useState<Importacao | null>(null);
  const fecharImportacao = () => setImportacao(null);

  return (
    <>
      {aviso ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo="O cadastro gravou.">
            {aviso}
          </Notice>
        </div>
      ) : null}

      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList>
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
            <RoomsTab salas={salas} blocos={blocos} acoes={acoes} periodo={periodo} />
          )}
        </TabsContent>
        <TabsContent value="blocos">
          {erroDeLeitura ? (
            <ErroDeLeitura mensagem={erroDeLeitura} />
          ) : (
            <BlocksTab blocos={blocos} salas={salas} acoes={acoes} />
          )}
        </TabsContent>
        <TabsContent value="cursos">
          <CoursesTab onImportar={() => setImportacao("cursos")} />
        </TabsContent>
        <TabsContent value="faixas">
          <SlotsTab />
        </TabsContent>
        <TabsContent value="fora">
          <OutOfClassTab onImportar={() => setImportacao("fora")} />
        </TabsContent>
        <TabsContent value="catalogo">
          <CatalogTab onImportar={() => setImportacao("catalogo")} />
        </TabsContent>
      </Tabs>

      {importacao === "cursos" ? (
        <ImportDialog cfg={configCursos()} onFechar={fecharImportacao} onGravado={fecharImportacao} />
      ) : null}
      {importacao === "catalogo" ? (
        <ImportDialog cfg={configCatalogo()} onFechar={fecharImportacao} onGravado={fecharImportacao} />
      ) : null}
      {importacao === "fora" ? (
        <ImportDialog cfg={configForaDaSala()} onFechar={fecharImportacao} onGravado={fecharImportacao} />
      ) : null}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={() => resetarCadastro()}
          className="text-[12.5px] text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground"
        >
          Descartar as mudanças desta sessão
        </button>
      </div>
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
