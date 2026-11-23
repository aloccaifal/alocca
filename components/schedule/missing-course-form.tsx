"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/shared/notice";
import { blocosAtuais, criarCurso } from "@/components/registry/registry-store";
import type { NivelCurso } from "@/components/registry/registry-data";
import { suggestAcronym } from "@/lib/official-schedule/course";

const LEVELS: NivelCurso[] = ["Técnico integrado", "Subsequente", "PROEJA", "Superior"];

/**
 * Cadastrar o curso que o PDF menciona sem sair da conferência. O formulário é inline porque a
 * pessoa está no meio de uma revisão: um modal aqui empurraria a turma que ela estava olhando para
 * trás da cortina. A sigla vem sugerida do próprio nome do PDF e é editável — quem conhece o
 *IFAL escolhe a sigla que a instituição usa.
 */
export function MissingCourseForm({
  courseInPdf: cursoNoPdf,
  pdfLevel: nivelDoPdf,
  onCreated: onCriado,
  onCancel: onCancelar,
}: {
  courseInPdf: string;
  pdfLevel: NivelCurso | null;
  onCreated: (acronym: string) => void;
  onCancel: () => void;
}) {
  const [acronym, setAcronym] = useState(() => suggestAcronym(cursoNoPdf));
  const [name, setName] = useState(cursoNoPdf);
  // O título do PDF às vezes diz o nível; quando não diz, a pessoa escolhe — não inventamos.
  const [level, setLevel] = useState<NivelCurso | "">(nivelDoPdf ?? "");
  const [block, setBlock] = useState("");
  const [error, setError] = useState<string | null>(null);
  const blocks = blocosAtuais();

  function register() {
    if (!level) {
      setError("Escolha o nível do curso.");
      return;
    }
    const normalized = acronym.trim().toUpperCase();
    const result = criarCurso({ sigla: normalized, nome: name, nivel: level, bloco: block });
    if (result.ok) onCriado(normalized);
    else setError(result.motivo);
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        register();
      }}
    >
      <p className="text-sm">
        Cadastrar <b>{cursoNoPdf}</b> — o curso aparece no PDF mas não no cadastro.
      </p>

      {error ? (
        <Notice tom="atencao" titulo="Não deu para cadastrar">
          {error}
        </Notice>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <div className="flex w-32 flex-col gap-1">
          <Label htmlFor="curso-faltante-sigla">Sigla</Label>
          <Input
            id="curso-faltante-sigla"
            value={acronym}
            onChange={(e) => setAcronym(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <Label htmlFor="curso-faltante-nome">Nome</Label>
          <Input id="curso-faltante-nome" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex w-44 flex-col gap-1">
          <Label htmlFor="curso-faltante-nivel">Nível</Label>
          <select
            id="curso-faltante-nivel"
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            value={level}
            onChange={(e) => setLevel(e.target.value as NivelCurso | "")}
          >
            <option value="">escolher…</option>
            {LEVELS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div className="flex w-40 flex-col gap-1">
          <Label htmlFor="curso-faltante-bloco">Bloco</Label>
          <select
            id="curso-faltante-bloco"
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            value={block}
            onChange={(e) => setBlock(e.target.value)}
          >
            <option value="">nenhum</option>
            {Object.keys(blocks).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Cadastrar curso
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
