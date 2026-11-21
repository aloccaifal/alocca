"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/shared/notice";
import { blocosAtuais, criarCurso } from "@/components/registry/registry-store";
import type { NivelCurso } from "@/components/registry/registry-data";
import { sugerirSigla } from "@/lib/horario-oficial/curso";

const NIVEIS: NivelCurso[] = ["Técnico integrado", "Subsequente", "PROEJA", "Superior"];

/**
 * Cadastrar o curso que o PDF menciona sem sair da conferência. O formulário é inline porque a
 * pessoa está no meio de uma revisão: um modal aqui empurraria a turma que ela estava olhando para
 * trás da cortina. A sigla vem sugerida do próprio nome do PDF e é editável — quem conhece o
 *IFAL escolhe a sigla que a instituição usa.
 */
export function FormCursoFaltante({
  cursoNoPdf,
  nivelDoPdf,
  onCriado,
  onCancelar,
}: {
  cursoNoPdf: string;
  nivelDoPdf: NivelCurso | null;
  onCriado: (sigla: string) => void;
  onCancelar: () => void;
}) {
  const [sigla, setSigla] = useState(() => sugerirSigla(cursoNoPdf));
  const [nome, setNome] = useState(cursoNoPdf);
  // O título do PDF às vezes diz o nível; quando não diz, a pessoa escolhe — não inventamos.
  const [nivel, setNivel] = useState<NivelCurso | "">(nivelDoPdf ?? "");
  const [bloco, setBloco] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const blocos = blocosAtuais();

  function cadastrar() {
    if (!nivel) {
      setErro("Escolha o nível do curso.");
      return;
    }
    const normalizada = sigla.trim().toUpperCase();
    const resultado = criarCurso({ sigla: normalizada, nome, nivel, bloco });
    if (resultado.ok) onCriado(normalizada);
    else setErro(resultado.motivo);
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        cadastrar();
      }}
    >
      <p className="text-sm">
        Cadastrar <b>{cursoNoPdf}</b> — o curso aparece no PDF mas não no cadastro.
      </p>

      {erro ? (
        <Notice tom="atencao" titulo="Não deu para cadastrar">
          {erro}
        </Notice>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <div className="flex w-32 flex-col gap-1">
          <Label htmlFor="curso-faltante-sigla">Sigla</Label>
          <Input
            id="curso-faltante-sigla"
            value={sigla}
            onChange={(e) => setSigla(e.target.value)}
            aria-invalid={erro ? true : undefined}
          />
        </div>
        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <Label htmlFor="curso-faltante-nome">Nome</Label>
          <Input id="curso-faltante-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="flex w-44 flex-col gap-1">
          <Label htmlFor="curso-faltante-nivel">Nível</Label>
          <select
            id="curso-faltante-nivel"
            className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            value={nivel}
            onChange={(e) => setNivel(e.target.value as NivelCurso | "")}
          >
            <option value="">escolher…</option>
            {NIVEIS.map((n) => (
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
            value={bloco}
            onChange={(e) => setBloco(e.target.value)}
          >
            <option value="">nenhum</option>
            {Object.keys(blocos).map((b) => (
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
