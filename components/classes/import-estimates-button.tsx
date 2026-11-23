"use client";

import { useState } from "react";
import { Upload } from "lucide-react";

import { ImportDialog } from "@/components/import/import-dialog";
import { Button } from "@/components/ui/button";

import { importarEstimativasAction } from "@/lib/turmas/actions";

import { configEstimativas } from "./estimates-import";

/** `turmas` são as do semestre de trabalho, lidas no servidor, para a prévia casar o nome. */
export function ImportarEstimativasButton({ turmas }: { turmas: { id: number; nome: string }[] }) {
  const [aberta, setAberta] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberta(true)}>
        <Upload />
        Importar estimativas de alunos
      </Button>
      {aberta ? (
        <ImportDialog
          cfg={configEstimativas(turmas, importarEstimativasAction)}
          onFechar={() => setAberta(false)}
          onGravado={() => setAberta(false)}
        />
      ) : null}
    </>
  );
}
