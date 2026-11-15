"use client";

import { useState } from "react";
import { Upload } from "lucide-react";

import { ImportDialog } from "@/components/import/import-dialog";
import { Button } from "@/components/ui/button";

import { configEstimativas } from "./estimativas-import";
import { useTurmas } from "./store";

export function ImportarEstimativasButton() {
  const [aberta, setAberta] = useState(false);
  const turmas = useTurmas();

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberta(true)}>
        <Upload />
        Importar estimativas de alunos
      </Button>
      {aberta ? (
        <ImportDialog
          cfg={configEstimativas(turmas)}
          onFechar={() => setAberta(false)}
          onGravado={() => setAberta(false)}
        />
      ) : null}
    </>
  );
}
