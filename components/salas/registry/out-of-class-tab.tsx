"use client";

import { useState } from "react";
import { Plus, Upload, X } from "lucide-react";

import { Notice } from "@/components/salas/notice";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { explicacoesCadastro } from "./registry-data";
import { adicionarDisciplinaFora, removerDisciplinaFora, useDisciplinasFora } from "./registry-store";

/**
 * Disciplinas que não acontecem na sala de referência da turma — Educação Física,
 * Arte, atividades externas. A faixa dessas aulas fica livre para outra turma usar,
 * e é por isso que a lista entra na alocação.
 */
export function OutOfClassTab({ onImportar }: { onImportar: () => void }) {
  const disciplinas = useDisciplinasFora();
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

      <div className="flex flex-wrap gap-2 px-5 pt-3">
        {disciplinas.length === 0 ? (
          <p className="text-[13.5px] text-muted-foreground">
            Nenhuma disciplina fora da sala. Enquanto a lista estiver vazia, toda aula ocupa a
            sala de referência da turma.
          </p>
        ) : (
          disciplinas.map((disc) => (
            <span
              key={disc}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2 py-1 text-[13px]"
            >
              {disc}
              <button
                type="button"
                aria-label={`Tirar ${disc} da lista`}
                className="text-muted-foreground hover:text-destructive"
                onClick={() => {
                  const resultado = removerDisciplinaFora(disc);
                  setRecusa(resultado.ok ? null : resultado.motivo);
                }}
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </span>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2.5 px-5 pt-4 pb-5">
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
          onClick={() => {
            const resultado = adicionarDisciplinaFora(nova);
            if (resultado.ok) setNova("");
            setRecusa(resultado.ok ? null : resultado.motivo);
          }}
        >
          <Plus />
          Incluir
        </Button>
      </div>

      {recusa ? (
        <div className="px-5 pb-5">
          <Notice tom="atencao" titulo="A disciplina não entrou na lista.">
            {recusa}
          </Notice>
        </div>
      ) : null}
    </SectionCard>
  );
}
