"use client";

import { useState } from "react";
import { Upload } from "lucide-react";

import { type AcoesDaImportacao, ServiceImportDialog } from "@/components/import/service-import-dialog";
import { Button } from "@/components/ui/button";

/**
 * A vistoria de várias salas do semestre da tela por planilha modelo (RF092): uma linha por sala e item,
 * como no formulário impresso. A prévia mostra o que cada linha faz, e só o confirmado é gravado (RN43).
 */
export function InspectionImportButton({ semestreId, acoes }: { semestreId: number; acoes: AcoesDaImportacao }) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberto(true)}>
        <Upload />
        Importar vistorias
      </Button>
      {aberto ? (
        <ServiceImportDialog cadastro="vistorias" semestreId={semestreId} acoes={acoes} onFechar={() => setAberto(false)} />
      ) : null}
    </>
  );
}
