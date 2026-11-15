"use client";

import { useState } from "react";
import { Upload } from "lucide-react";

import { ImportDialog } from "@/components/salas/import/import-dialog";
import { Button } from "@/components/ui/button";

import { configHorarioOficial } from "./schedule-logic";

export function ImportarPlanilhaButton() {
  const [aberta, setAberta] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberta(true)}>
        <Upload />
        Importar por planilha modelo
      </Button>
      {aberta ? (
        <ImportDialog
          cfg={configHorarioOficial()}
          onFechar={() => setAberta(false)}
          onGravado={() => setAberta(false)}
        />
      ) : null}
    </>
  );
}
