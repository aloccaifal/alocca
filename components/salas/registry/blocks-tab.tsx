"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";

import { EntityDialog } from "@/components/salas/entity-dialog";
import { RowActionsMenu } from "@/components/salas/row-actions-menu";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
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

import { explicacoesCadastro } from "./registry-data";
import {
  criarBloco,
  excluirBloco,
  renomearBloco,
  useBlocos,
  useCursos,
  useSalas,
} from "./registry-store";

/**
 * Blocos do campus. A sigla abre o código de cada sala, por isso não se muda e
 * o bloco que tem sala cadastrada não se exclui: as salas ficariam sem
 * localização, e o mapa perderia o agrupamento.
 */
export function BlocksTab({ onImportar }: { onImportar: () => void }) {
  const blocos = useBlocos();
  const salas = useSalas();
  const cursos = useCursos();
  const [edicao, setEdicao] = useState<string | null | "novo">(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  function excluir(sigla: string) {
    const resultado = excluirBloco(sigla);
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
              <Button type="button" variant="outline" size="sm" onClick={onImportar}>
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
            {Object.entries(blocos).map(([sigla, nome]) => {
              const ativas = salas.filter((s) => s.bloco === sigla && s.situacao === "Ativa");
              const cadeiras = ativas.reduce((total, s) => total + (s.cadeiras ?? 0), 0);
              const cursosDoBloco = cursos.filter((c) => c.bloco === sigla);
              return (
                <TableRow key={sigla}>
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
                          <DropdownMenuItem variant="destructive" onSelect={() => excluir(sigla)}>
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

      {edicao !== null ? (
        <BlockDialog sigla={edicao === "novo" ? null : edicao} onFechar={() => setEdicao(null)} />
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

function BlockDialog({ sigla, onFechar }: { sigla: string | null; onFechar: () => void }) {
  const blocos = useBlocos();
  const nome = sigla ? blocos[sigla] : "";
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
      onSalvar={(v) => {
        const resultado = sigla ? renomearBloco(sigla, v.nome) : criarBloco({ sigla: v.sigla, nome: v.nome });
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    />
  );
}
