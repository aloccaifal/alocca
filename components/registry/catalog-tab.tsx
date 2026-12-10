"use client";

import { useState } from "react";
import { Pencil, Plus, Undo2, Upload, X } from "lucide-react";

import { EntityDialog } from "@/components/shared/entity-dialog";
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

import type { vistoria } from "@aloca/contracts";
import { Notice } from "@/components/shared/notice";
import type { Resultado } from "@/lib/server/resultado";

import { explicacoesCadastro } from "./registry-data";

type Item = vistoria.ItemDoCatalogo;

export type AcoesDoCatalogo = {
  incluir: (nome: string) => Promise<Resultado<Item>>;
  renomear: (pedido: { id: number; nome: string }) => Promise<Resultado<Item>>;
  tirar: (id: number) => Promise<Resultado<Item>>;
  devolver: (id: number) => Promise<Resultado<Item>>;
};

/** O catálogo de vistoria do banco: tirar um item do formulário mantém o que as vistorias anteriores contaram. */
export function CatalogTab({
  itens,
  salasComDefeito,
  acoes,
  onImportar,
}: {
  itens: Item[];
  /** Quantas salas têm o item com defeito na última vistoria, pelo nome do item. */
  salasComDefeito: Record<string, number>;
  acoes: AcoesDoCatalogo;
  onImportar: () => void;
}) {
  const [edicao, setEdicao] = useState<Item | "novo" | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  async function alternar(item: Item) {
    try {
      const r = await (item.noFormulario ? acoes.tirar(item.id) : acoes.devolver(item.id));
      setRecusa(r.ok ? null : r.motivo);
    } catch {
      setRecusa("Falha ao gravar no banco.");
    }
  }

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Catálogo de vistoria"
          descricao="Itens conferidos em cada sala. Tirar um item do formulário mantém o histórico das vistorias."
          info={{ assunto: "catálogo", texto: explicacoesCadastro.catalogo }}
          acao={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onImportar}>
                <Upload />
                Importar catálogo
              </Button>
              <Button type="button" size="sm" onClick={() => setEdicao("novo")}>
                <Plus />
                Novo item
              </Button>
            </div>
          }
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Item de vistoria</TableHead>
              <TableHead className="w-[16%] text-right">Salas com defeito</TableHead>
              <TableHead className="w-[18%]">Situação</TableHead>
              <TableHead className="w-[200px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {itens.map((item) => {
              const comDefeito = salasComDefeito[item.nome] ?? 0;
              return (
                <TableRow key={item.id}>
                  <TableCell className="font-semibold">{item.nome}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {comDefeito ? <span className="font-semibold text-warning">{comDefeito}</span> : 0}
                  </TableCell>
                  <TableCell>
                    <StatusChip tom={item.noFormulario ? "ok" : "neutro"}>
                      {item.noFormulario ? "No formulário" : "Fora do formulário"}
                    </StatusChip>
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu
                      rotulo={`Ações do item ${item.nome}`}
                      itens={
                        <>
                          <DropdownMenuItem onSelect={() => setEdicao(item)}>
                            <Pencil aria-hidden />
                            Renomear
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => void alternar(item)}>
                            {item.noFormulario ? <X aria-hidden /> : <Undo2 aria-hidden />}
                            {item.noFormulario ? "Tirar do formulário" : "Voltar ao formulário"}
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

      {recusa ? (
        <Notice tom="atencao" titulo="O item não mudou.">
          {recusa}
        </Notice>
      ) : null}
      {edicao !== null ? <ItemDialog item={edicao === "novo" ? null : edicao} acoes={acoes} onFechar={() => setEdicao(null)} /> : null}
    </>
  );
}

function ItemDialog({ item, acoes, onFechar }: { item: Item | null; acoes: AcoesDoCatalogo; onFechar: () => void }) {
  return (
    <EntityDialog
      titulo={item ? `Renomear ${item.nome}` : "Novo item de vistoria"}
      descricao={item ? "O novo nome vale também nas vistorias já registradas." : "O item passa a aparecer no formulário de vistoria."}
      botao={item ? "Salvar" : "Cadastrar item"}
      campos={[{ id: "nome", rotulo: "Nome do item", valor: item?.nome ?? "", dica: "Ex.: Caixa de som" }]}
      onSalvar={async (v) => {
        try {
          const resultado = item ? await acoes.renomear({ id: item.id, nome: v.nome }) : await acoes.incluir(v.nome);
          return resultado.ok ? null : resultado.motivo;
        } catch {
          return "Falha ao gravar no banco.";
        }
      }}
      onFechar={onFechar}
    />
  );
}
