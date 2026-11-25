"use client";

import { useState } from "react";
import { Plus, Upload, X } from "lucide-react";

import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { cadastros } from "@aloca/contracts";
import type { Resultado } from "@/lib/server/resultado";

import { explicacoesCadastro } from "./registry-data";

export type AcoesDeDisciplinasFora = {
  incluir: (nome: string) => Promise<Resultado<cadastros.DisciplinaForaDaSala>>;
  remover: (id: number) => Promise<Resultado<void>>;
};

/** As disciplinas fora da sala do banco (UC05): valem para todos os semestres. */
export function OutOfClassTab({
  disciplinas,
  acoes,
  onImportar,
}: {
  disciplinas: cadastros.DisciplinaForaDaSala[];
  acoes: AcoesDeDisciplinasFora;
  onImportar: () => void;
}) {
  const [gravando, setGravando] = useState(false);

  async function rodar(fazer: () => Promise<Resultado<unknown>>): Promise<boolean> {
    setGravando(true);
    try {
      const r = await fazer();
      setRecusa(r.ok ? null : r.motivo);
      return r.ok;
    } catch {
      setRecusa("Falha ao gravar no banco.");
      return false;
    } finally {
      setGravando(false);
    }
  }
  const [nova, setNova] = useState("");
  const [recusa, setRecusa] = useState<string | null>(null);

  return (
    <SectionCard>
      <SectionTitle
        titulo="Disciplinas fora da sala"
        descricao="A aula dessas disciplinas não toma a sala de referência da turma."
        info={{ assunto: "fora da sala", texto: explicacoesCadastro.fora }}
        extra={
          <span className="text-[13px] text-muted-foreground">
            {disciplinas.length} {disciplinas.length === 1 ? "disciplina" : "disciplinas"}
          </span>
        }
        acao={
          <Button type="button" variant="outline" size="sm" onClick={onImportar}>
            <Upload />
            Importar lista
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2 px-6 pt-5">
        {disciplinas.length === 0 ? (
          <p className="text-[13.5px] text-muted-foreground">
            Nenhuma disciplina fora da sala. Enquanto a lista estiver vazia, toda aula ocupa a
            sala de referência da turma.
          </p>
        ) : (
          disciplinas.map(({ id, nome: disc }) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2 py-1 text-[13px]"
            >
              {disc}
              <button
                type="button"
                aria-label={`Tirar ${disc} da lista`}
                className="text-muted-foreground hover:text-destructive"
                disabled={gravando}
                onClick={() => void rodar(() => acoes.remover(id))}
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </span>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2.5 px-6 pt-5 pb-5">
        <div className="grid min-w-[240px] gap-1.5">
          <Label htmlFor="fora-nova" className="text-[12.5px]">
            Incluir disciplina
          </Label>
          <Input
            id="fora-nova"
            value={nova}
            placeholder="Ex.: Educação Física"
            onChange={(e) => setNova(e.target.value)}
          />
        </div>
        <Button
          type="button"
          size="sm"
          disabled={gravando || !nova.trim()}
          onClick={async () => {
            if (await rodar(() => acoes.incluir(nova.trim()))) setNova("");
          }}
        >
          <Plus />
          Incluir
        </Button>
      </div>

      {recusa ? (
        <div className="px-6 pb-5">
          <Notice tom="atencao" titulo="A disciplina não entrou na lista.">
            {recusa}
          </Notice>
        </div>
      ) : null}
    </SectionCard>
  );
}
