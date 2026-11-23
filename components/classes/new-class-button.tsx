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

import type { incluirTurmaAction } from "@/lib/turmas/actions";

export function NovaTurmaButton({
  cursos,
  turnos,
  incluir,
}: {
  cursos: { id: number; sigla: string; nome: string }[];
  turnos: { id: number; nome: string }[];
  incluir: typeof incluirTurmaAction;
}) {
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
      opcoes: cursos.map((c) => ({ valor: String(c.id), rotulo: c.nome })),
    },
    {
      id: "turno",
      rotulo: "Turno",
      tipo: "select",
      valor: String(turnos[0]?.id ?? ""),
      opcoes: turnos.map((t) => ({ valor: String(t.id), rotulo: t.nome })),
    },
  ];

  function fechar() {
    setAberta(false);
    setIngresso(false);
    setVagas("");
  }

  async function salvar(valores: Record<string, string>): Promise<string | null> {
    const resultado = await incluir({
      nome: valores.codigo,
      cursoId: Number(valores.curso),
      turnoId: Number(valores.turno),
      deIngresso: ingresso,
      vagasOfertadas: ingresso && vagas.trim() ? Number(vagas) : null,
      reoferta: false,
    });
    if (!resultado.ok) return resultado.motivo;
    router.push(resultado.dados.href);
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
