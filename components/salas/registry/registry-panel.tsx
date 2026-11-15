"use client";

import { useState } from "react";

import { Notice } from "@/components/salas/notice";
import { ImportDialog } from "@/components/salas/import/import-dialog";
import { useTurmas } from "@/components/salas/classes/store";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { BlocksTab } from "./blocks-tab";
import { CatalogTab } from "./catalog-tab";
import { CoursesTab } from "./courses-tab";
import { OutOfClassTab } from "./out-of-class-tab";
import { RoomsTab } from "./rooms-tab";
import { SlotsTab } from "./slots-tab";
import { configCatalogo, configCursos, configForaDaSala, configSalas } from "./import-configs";
import { resetarCadastro, useAvisoCadastro } from "./registry-store";

type Aba = "salas" | "blocos" | "cursos" | "faixas" | "fora" | "catalogo";
type Importacao = "salas" | "cursos" | "catalogo" | "fora";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "salas", rotulo: "Salas" },
  { valor: "blocos", rotulo: "Blocos" },
  { valor: "cursos", rotulo: "Cursos" },
  { valor: "faixas", rotulo: "Turnos e faixas de horário" },
  { valor: "fora", rotulo: "Disciplinas fora da sala" },
  { valor: "catalogo", rotulo: "Catálogo de vistoria" },
];

/**
 * O cadastro do campus. Tudo que as outras telas lêem nasce aqui: salas e blocos,
 * cursos, faixas de horário, o catálogo que a vistoria percorre e as disciplinas
 * que não ocupam sala. Por isso a tela é a primeira do semestre — e por isso cada
 * recusa aqui é escrita na tela, não silenciosa.
 */
export function RegistryPanel({ abaInicial = "salas" }: { abaInicial?: string }) {
  const aviso = useAvisoCadastro();
  const turmas = useTurmas();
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
          <RoomsTab onImportar={() => setImportacao("salas")} />
        </TabsContent>
        <TabsContent value="blocos">
          <BlocksTab onImportar={() => setImportacao("salas")} />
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

      {importacao === "salas" ? (
        <ImportDialog cfg={configSalas(turmas)} onFechar={fecharImportacao} onGravado={fecharImportacao} />
      ) : null}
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
