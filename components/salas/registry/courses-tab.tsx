"use client";

import { useState } from "react";
import { Pencil, Plus, Undo2, Upload, X } from "lucide-react";

import { EntityDialog } from "@/components/salas/entity-dialog";
import { Notice } from "@/components/salas/notice";
import { RowActionsMenu } from "@/components/salas/row-actions-menu";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useTurmas } from "../classes/store";

import type { NivelCurso } from "./registry-data";
import { explicacoesCadastro } from "./registry-data";
import { alterarCurso, alternarCurso, criarCurso, useBlocos, useCursos } from "./registry-store";

const NIVEIS: NivelCurso[] = ["Técnico integrado", "Subsequente", "PROEJA", "Superior"];

/**
 * Cursos do campus. O bloco de referência é o que pesa na ordem das sugestões de
 * sala; desativar um curso que ainda tem turma no semestre é recusado — a turma
 * ficaria sem curso na alocação.
 */
export function CoursesTab({ onImportar }: { onImportar: () => void }) {
  const cursos = useCursos();
  const blocos = useBlocos();
  const turmas = useTurmas();
  const [edicao, setEdicao] = useState<string | null | "novo">(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  function alternar(sigla: string) {
    const resultado = alternarCurso(sigla, turmas);
    if (!resultado.ok) setRecusa(resultado.motivo);
  }

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Cursos"
          descricao="O bloco de referência pesa na ordem das sugestões de sala."
          info={{ assunto: "cursos", texto: explicacoesCadastro.cursos }}
          acao={
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onImportar}>
                <Upload />
                Importar cursos
              </Button>
              <Button type="button" size="sm" onClick={() => setEdicao("novo")}>
                <Plus />
                Novo curso
              </Button>
            </div>
          }
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[10%]">Sigla</TableHead>
              <TableHead className="w-[28%]">Curso</TableHead>
              <TableHead className="w-[16%]">Nível de ensino</TableHead>
              <TableHead className="w-[18%]">Bloco de referência</TableHead>
              <TableHead className="w-[10%] text-right">Turmas</TableHead>
              <TableHead className="w-[10%]">Situação</TableHead>
              <TableHead className="w-[120px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cursos.map((curso) => (
              <CursoRow
                key={curso.sigla}
                sigla={curso.sigla}
                nome={curso.nome}
                nivel={curso.nivel}
                bloco={curso.bloco ? (blocos[curso.bloco] ?? curso.bloco) : null}
                inativo={curso.inativo}
                turmas={turmas.filter((t) => t.curso === curso.nome).length}
                onEditar={() => setEdicao(curso.sigla)}
                onAlternar={() => alternar(curso.sigla)}
              />
            ))}
          </TableBody>
        </Table>
      </SectionCard>

      {recusa ? (
        <Notice tom="atencao" titulo="O curso não pode ser desativado.">
          {recusa}
        </Notice>
      ) : null}

      {edicao !== null ? (
        <CourseDialog sigla={edicao === "novo" ? null : edicao} onFechar={() => setEdicao(null)} />
      ) : null}
    </>
  );
}

function CursoRow({
  sigla,
  nome,
  nivel,
  bloco,
  inativo,
  turmas,
  onEditar,
  onAlternar,
}: {
  sigla: string;
  nome: string;
  nivel: string;
  bloco: string | null;
  inativo: boolean;
  turmas: number;
  onEditar: () => void;
  onAlternar: () => void;
}) {
  return (
    <TableRow>
      <TableCell className="font-mono font-semibold">{sigla}</TableCell>
      <TableCell>{nome}</TableCell>
      <TableCell>
        <StatusChip tom={nivel.startsWith("Técnico") ? "info" : "neutro"}>{nivel}</StatusChip>
      </TableCell>
      <TableCell>{bloco ?? <span className="text-muted-foreground">nenhum</span>}</TableCell>
      <TableCell className="text-right tabular-nums">{turmas}</TableCell>
      <TableCell>
        <StatusChip tom={inativo ? "neutro" : "ok"}>{inativo ? "Desativado" : "Ativo"}</StatusChip>
      </TableCell>
      <TableCell>
        <RowActionsMenu
          rotulo={`Ações do curso ${sigla}`}
          itens={
            <>
              <DropdownMenuItem onSelect={onEditar}>
                <Pencil aria-hidden />
                Alterar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onAlternar}>
                {inativo ? <Undo2 aria-hidden /> : <X aria-hidden />}
                {inativo ? "Reativar" : "Desativar"}
              </DropdownMenuItem>
            </>
          }
        />
      </TableCell>
    </TableRow>
  );
}

function CourseDialog({ sigla, onFechar }: { sigla: string | null; onFechar: () => void }) {
  const cursos = useCursos();
  const blocos = useBlocos();
  const atual = cursos.find((c) => c.sigla === sigla);
  const opcoes = [{ valor: "", rotulo: "Nenhum" }].concat(
    Object.entries(blocos).map(([s, nome]) => ({ valor: s, rotulo: nome })),
  );

  return (
    <EntityDialog
      titulo={atual ? `Alterar ${atual.nome}` : "Novo curso"}
      campos={[
        {
          id: "sigla",
          rotulo: "Sigla",
          valor: sigla ?? "",
          bloqueado: Boolean(sigla),
          dica: "Ex.: ADM",
          ajuda: sigla ? "A sigla não muda: ela liga o curso às turmas." : "Código curto, usado nas planilhas.",
        },
        { id: "nome", rotulo: "Nome", valor: atual?.nome ?? "", dica: "Como no horário oficial" },
        {
          id: "nivel",
          rotulo: "Nível de ensino",
          tipo: "select",
          valor: atual?.nivel ?? "Técnico integrado",
          opcoes: NIVEIS.map((n) => ({ valor: n, rotulo: n })),
          ajuda: "No técnico, a sala vale para o ano letivo inteiro.",
        },
        {
          id: "bloco",
          rotulo: "Bloco de referência",
          tipo: "select",
          valor: atual?.bloco ?? "",
          opcional: true,
          opcoes,
        },
      ]}
      botao={atual ? "Salvar" : "Cadastrar curso"}
      onSalvar={(v) => {
        const resultado = atual
          ? alterarCurso(atual.sigla, { nome: v.nome, nivel: v.nivel as NivelCurso, bloco: v.bloco })
          : criarCurso({ sigla: v.sigla, nome: v.nome, nivel: v.nivel as NivelCurso, bloco: v.bloco });
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    />
  );
}
