"use client";

import { useState } from "react";
import { Upload } from "lucide-react";

import { ImportDialog } from "@/components/salas/import/import-dialog";
import { Button } from "@/components/ui/button";

import { configHorarioOficial } from "./schedule-logic";

/**
 * O caminho curto da importação: baixar a planilha modelo, preencher e trazer de
 * volta pelo diálogo, que confere linha por linha antes de gravar. Fica no cabeçalho
 * da tela, ao lado do título, porque é o que a pessoa procura antes de qualquer coisa.
 */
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
