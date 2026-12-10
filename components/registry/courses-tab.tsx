"use client";

import { useState } from "react";
import { cadastros } from "@aloca/contracts";
import { Pencil, Plus, Undo2, Upload, X } from "lucide-react";

import { EntityDialog } from "@/components/shared/entity-dialog";
import { Notice } from "@/components/shared/notice";
import { RowActionsMenu } from "@/components/shared/row-actions-menu";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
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
import type { Resultado } from "@/lib/server/resultado";

import { explicacoesCadastro } from "./registry-data";

type Curso = cadastros.CursoDaLista;
type Bloco = { id: number; sigla: string; nome: string };

export type AcoesDeCursos = {
  incluir: (pedido: cadastros.IncluirCurso) => Promise<Resultado<Curso>>;
  alterar: (pedido: cadastros.AlterarCurso) => Promise<Resultado<Curso>>;
  desativar: (id: number) => Promise<Resultado<Curso>>;
  reativar: (id: number) => Promise<Resultado<Curso>>;
};

/** Os cursos do banco (UC03): a desativação de curso com turmas no semestre o serviço recusa, e a tela mostra o motivo. */
export function CoursesTab({
  cursos,
  turmasPorCurso,
  blocos,
  acoes,
  onImportar,
}: {
  cursos: Curso[];
  /** Quantas turmas cada curso tem no semestre da tela, pelo id do curso. */
  turmasPorCurso: Record<number, number>;
  blocos: Bloco[];
  acoes: AcoesDeCursos;
  onImportar: () => void;
}) {
  const [edicao, setEdicao] = useState<Curso | "novo" | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  async function alternar(curso: Curso) {
    try {
      const resultado = await (curso.ativo ? acoes.desativar(curso.id) : acoes.reativar(curso.id));
      setRecusa(resultado.ok ? null : resultado.motivo);
    } catch {
      setRecusa("Falha ao gravar no banco.");
    }
  }

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Cursos"
          descricao="O bloco de referência pesa na ordem das sugestões de sala."
          info={{ assunto: "cursos", texto: explicacoesCadastro.cursos }}
          acao={
            <div className="flex flex-wrap items-center gap-2">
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
                key={curso.id}
                sigla={curso.sigla}
                nome={curso.nome}
                nivel={cadastros.ROTULO_DO_NIVEL_DE_ENSINO[curso.nivel]}
                bloco={curso.blocoReferencia?.nome ?? null}
                inativo={!curso.ativo}
                turmas={turmasPorCurso[curso.id] ?? 0}
                onEditar={() => setEdicao(curso)}
                onAlternar={() => void alternar(curso)}
              />
            ))}
          </TableBody>
        </Table>
        {cursos.length === 0 ? <p className="px-6 py-5 text-sm text-muted-foreground">Nenhum curso cadastrado.</p> : null}
      </SectionCard>

      {recusa ? (
        <Notice tom="atencao" titulo="O curso não mudou de situação.">
          {recusa}
        </Notice>
      ) : null}

      {edicao !== null ? (
        <CourseDialog curso={edicao === "novo" ? null : edicao} blocos={blocos} acoes={acoes} onFechar={() => setEdicao(null)} />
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

function CourseDialog({
  curso,
  blocos,
  acoes,
  onFechar,
}: {
  curso: Curso | null;
  blocos: Bloco[];
  acoes: AcoesDeCursos;
  onFechar: () => void;
}) {
  const opcoes = [{ valor: "", rotulo: "Nenhum" }].concat(blocos.map((b) => ({ valor: String(b.id), rotulo: b.nome })));

  return (
    <EntityDialog
      titulo={curso ? `Alterar ${curso.nome}` : "Novo curso"}
      campos={[
        {
          id: "sigla",
          rotulo: "Sigla",
          valor: curso?.sigla ?? "",
          bloqueado: Boolean(curso),
          dica: "Ex.: ADM",
          ajuda: curso ? "A sigla não muda: ela liga o curso às turmas e ao horário oficial." : "Código curto, usado nas planilhas.",
        },
        { id: "nome", rotulo: "Nome", valor: curso?.nome ?? "", dica: "Como no horário oficial" },
        {
          id: "nivel",
          rotulo: "Nível de ensino",
          tipo: "select",
          valor: curso?.nivel ?? "tecnico_integrado",
          opcoes: cadastros.NIVEIS_DE_ENSINO.map((n) => ({ valor: n, rotulo: cadastros.ROTULO_DO_NIVEL_DE_ENSINO[n] })),
          ajuda: "No técnico, a sala vale para o ano letivo inteiro.",
        },
        {
          id: "bloco",
          rotulo: "Bloco de referência",
          tipo: "select",
          valor: curso?.blocoReferencia ? String(curso.blocoReferencia.id) : "",
          opcional: true,
          opcoes,
        },
      ]}
      botao={curso ? "Salvar" : "Cadastrar curso"}
      onSalvar={async (v) => {
        const dados = {
          nome: v.nome,
          nivel: v.nivel as cadastros.NivelDeEnsino,
          blocoReferenciaId: v.bloco ? Number(v.bloco) : null,
        };
        try {
          const resultado = curso ? await acoes.alterar({ id: curso.id, ...dados }) : await acoes.incluir({ sigla: v.sigla, ...dados });
          return resultado.ok ? null : resultado.motivo;
        } catch {
          return "Falha ao gravar no banco.";
        }
      }}
      onFechar={onFechar}
    />
  );
}
