"use client";

import { useState } from "react";
import type { cadastros } from "@aloca/contracts";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";

import { EntityDialog } from "@/components/shared/entity-dialog";
import { RowActionsMenu } from "@/components/shared/row-actions-menu";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { AcoesDeSalas } from "./acoes-de-salas";
import { explicacoesCadastro } from "./registry-data";
import { useCursos } from "./registry-store";

export function BlocksTab({
  blocos,
  salas,
  acoes,
}: {
  blocos: cadastros.BlocoDaLista[];
  salas: cadastros.SalaDaLista[];
  acoes: AcoesDeSalas;
}) {
  const cursos = useCursos();
  const [edicao, setEdicao] = useState<string | null | "novo">(null);
  const [recusa, setRecusa] = useState<string | null>(null);
  // Excluir apaga do banco, e "Descartar as mudanças desta sessão" não volta: pergunta antes.
  const [aExcluir, setAExcluir] = useState<{ id: number; sigla: string } | null>(null);

  async function excluir(id: number) {
    setAExcluir(null);
    const resultado = await acoes.excluirBloco(id);
    if (!resultado.ok) setRecusa(resultado.motivo);
  }

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Blocos"
          descricao="A sigla abre o código de cada sala do bloco."
          info={{ assunto: "blocos", texto: explicacoesCadastro.blocos }}
          acao={
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] text-muted-foreground">
                A importação volta quando gravar no banco.
              </span>
              <Button type="button" variant="outline" size="sm" disabled>
                <Upload />
                Importar blocos e salas
              </Button>
              <Button type="button" size="sm" onClick={() => setEdicao("novo")}>
                <Plus />
                Novo bloco
              </Button>
            </div>
          }
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[12%]">Sigla</TableHead>
              <TableHead className="w-[26%]">Nome</TableHead>
              <TableHead className="w-[12%] text-right">Salas ativas</TableHead>
              <TableHead className="w-[12%] text-right">Cadeiras</TableHead>
              <TableHead>Bloco de referência de</TableHead>
              <TableHead className="w-[120px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {blocos.map(({ id, sigla, nome }) => {
              const ativas = salas.filter((s) => s.bloco.sigla === sigla && s.situacao !== "desativada");
              const cadeiras = ativas.reduce((total, s) => total + (s.capacidade ?? 0), 0);
              const cursosDoBloco = cursos.filter((c) => c.bloco === sigla);
              return (
                <TableRow key={id}>
                  <TableCell className="font-mono font-semibold">{sigla}</TableCell>
                  <TableCell>{nome}</TableCell>
                  <TableCell className="text-right tabular-nums">{ativas.length}</TableCell>
                  <TableCell className="text-right tabular-nums">{cadeiras}</TableCell>
                  <TableCell className="text-[13px]">
                    {cursosDoBloco.length ? cursosDoBloco.map((c) => c.nome).join(", ") : <span className="text-muted-foreground">nenhum curso</span>}
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu
                      rotulo={`Ações do bloco ${sigla}`}
                      itens={
                        <>
                          <DropdownMenuItem onSelect={() => setEdicao(sigla)}>
                            <Pencil aria-hidden />
                            Alterar
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setAExcluir({ id, sigla })}>
                            <Trash2 aria-hidden />
                            Excluir bloco
                          </DropdownMenuItem>
                        </>
                      }
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </SectionCard>

      {aExcluir ? (
        <Dialog open onOpenChange={(aberto) => !aberto && setAExcluir(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir o bloco {aExcluir.sigla}?</DialogTitle>
              <DialogDescription>
                Isso apaga o bloco {aExcluir.sigla} do cadastro e não tem volta. Bloco com sala não se exclui.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAExcluir(null)}>
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={() => excluir(aExcluir.id)}>
                Confirmar exclusão
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {edicao !== null ? (
        <BlockDialog
          bloco={edicao === "novo" ? null : (blocos.find((b) => b.sigla === edicao) ?? null)}
          acoes={acoes}
          onFechar={() => setEdicao(null)} />
      ) : null}

      {recusa ? (
        <Dialog open onOpenChange={(aberto) => !aberto && setRecusa(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>O bloco não pode ser excluído</DialogTitle>
              <DialogDescription>{recusa}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" onClick={() => setRecusa(null)}>
                Entendi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function BlockDialog({
  bloco,
  acoes,
  onFechar,
}: {
  bloco: cadastros.BlocoDaLista | null;
  acoes: AcoesDeSalas;
  onFechar: () => void;
}) {
  const sigla = bloco?.sigla ?? null;
  const nome = bloco?.nome ?? "";
  return (
    <EntityDialog
      titulo={sigla ? `Alterar o ${nome}` : "Novo bloco"}
      campos={[
        {
          id: "sigla",
          rotulo: "Sigla",
          valor: sigla ?? "",
          bloqueado: Boolean(sigla),
          dica: "Ex.: BCUL",
          ajuda: sigla
            ? "A sigla não muda: ela abre o código das salas do bloco."
            : "De 2 a 6 letras maiúsculas. Abre o código das salas.",
        },
        { id: "nome", rotulo: "Nome", valor: nome, dica: "Ex.: Bloco de Cultura" },
      ]}
      botao={sigla ? "Salvar" : "Cadastrar bloco"}
      onSalvar={async (v) => {
        const resultado = bloco
          ? await acoes.renomearBloco({ id: bloco.id, nome: v.nome })
          : await acoes.incluirBloco({ sigla: v.sigla, nome: v.nome });
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    />
  );
}
