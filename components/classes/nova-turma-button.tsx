"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

import {
  EntityDialog,
  type CampoFormulario,
} from "@/components/shared/entity-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { cursos, turnos, type Turno } from "./classes-data";
import { incluirTurma } from "./store";

export function NovaTurmaButton() {
  const [aberta, setAberta] = useState(false);
  const [ingresso, setIngresso] = useState(false);
  const [vagas, setVagas] = useState("");
  const router = useRouter();

  const campos: CampoFormulario[] = [
    {
      id: "codigo",
      rotulo: "Nome",
      dica: "Ex.: 914C ou 2º P de Letras",
      ajuda: "Único no semestre, sem diferenciar maiúsculas de minúsculas.",
    },
    {
      id: "curso",
      rotulo: "Curso",
      tipo: "select",
      dica: "Escolha o curso",
      opcoes: cursos.map((c) => ({ valor: c, rotulo: c })),
    },
    {
      id: "turno",
      rotulo: "Turno",
      tipo: "select",
      valor: "Manhã",
      opcoes: turnos.map((t) => ({ valor: t, rotulo: t })),
    },
    {
      id: "alunos",
      rotulo: "Estimativa de alunos",
      tipo: "numero",
      opcional: true,
      ajuda: "Sem estimativa de alunos, a turma entra nas pendências.",
    },
  ];

  function fechar() {
    setAberta(false);
    setIngresso(false);
    setVagas("");
  }

  function salvar(valores: Record<string, string>): string | null {
    const resultado = incluirTurma({
      codigo: valores.codigo,
      curso: valores.curso,
      turno: valores.turno as Turno,
      alunos: valores.alunos?.trim() ? Number(valores.alunos) : undefined,
      ingresso,
      vagas: ingresso && vagas.trim() ? Number(vagas) : undefined,
    });
    if (!resultado.ok) return resultado.motivo;
    fechar();
    router.push(`/alocacao/turmas/${resultado.id}`);
    return null;
  }

  if (!aberta) {
    return (
      <Button type="button" onClick={() => setAberta(true)}>
        <Plus />
        Incluir turma
      </Button>
    );
  }

  return (
    <EntityDialog
      titulo="Incluir turma"
      descricao="Para turmas que não vieram no horário oficial, como uma reoferta. Depois, inclua as disciplinas e as aulas."
      campos={campos}
      botao="Incluir turma"
      onSalvar={salvar}
      onFechar={fechar}
    >
      <div className="grid gap-1.5">
        <Label
          htmlFor="nova-turma-ingresso"
          className="flex items-center gap-2 text-[13px] font-normal"
        >
          <Checkbox
            id="nova-turma-ingresso"
            checked={ingresso}
            onCheckedChange={(marcado) => setIngresso(marcado === true)}
          />
          Turma de ingresso (com vagas ofertadas)
        </Label>
        {ingresso ? (
          <div className="grid gap-1.5">
            <Label htmlFor="nova-turma-vagas" className="text-[12.5px]">
              Vagas ofertadas
            </Label>
            <Input
              id="nova-turma-vagas"
              type="number"
              min={1}
              value={vagas}
              onChange={(e) => setVagas(e.target.value)}
            />
          </div>
        ) : null}
      </div>
    </EntityDialog>
  );
}
