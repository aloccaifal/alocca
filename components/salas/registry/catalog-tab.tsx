"use client";

import { useState } from "react";
import { Pencil, Plus, Undo2, Upload, X } from "lucide-react";

import { EntityDialog } from "@/components/salas/entity-dialog";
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

import { useSalas } from "./registry-store";
import { explicacoesCadastro } from "./registry-data";
import { alternarItemVistoria, criarItemVistoria, renomearItemVistoria, useCatalogo } from "./registry-store";

/**
 * Itens que a vistoria confere em cada sala. Tirar um item do formulário não apaga
 * o que já foi vistoriado: ele continua no histórico das salas, só deixa de ser
 * perguntado na próxima vistoria.
 */
export function CatalogTab({ onImportar }: { onImportar: () => void }) {
  const catalogo = useCatalogo();
  const salas = useSalas();
  const [edicao, setEdicao] = useState<string | null | "novo">(null);

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Catálogo de vistoria"
          descricao="Itens conferidos em cada sala. Tirar um item do formulário mantém o histórico das vistorias."
          info={{ assunto: "catálogo", texto: explicacoesCadastro.catalogo }}
          acao={
            <div className="flex items-center gap-2">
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
              <TableHead className="w-[14%] text-right">Salas com o item</TableHead>
              <TableHead className="w-[12%] text-right">Com defeito</TableHead>
              <TableHead className="w-[18%]">Situação</TableHead>
              <TableHead className="w-[200px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {catalogo.map((item) => {
              const com = salas.filter((s) => s.itens[item.nome] !== undefined);
              const comDefeito = com.filter((s) => s.itens[item.nome] === false);
              return (
                <TableRow key={item.nome}>
                  <TableCell className="font-semibold">{item.nome}</TableCell>
                  <TableCell className="text-right tabular-nums">{com.length}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {comDefeito.length ? (
                      <span className="font-semibold text-warning">{comDefeito.length}</span>
                    ) : (
                      0
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusChip tom={item.ativo ? "ok" : "neutro"}>
                      {item.ativo ? "No formulário" : "Fora do formulário"}
                    </StatusChip>
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu
                      rotulo={`Ações do item ${item.nome}`}
                      itens={
                        <>
                          <DropdownMenuItem onSelect={() => setEdicao(item.nome)}>
                            <Pencil aria-hidden />
                            Renomear
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => alternarItemVistoria(item.nome)}>
                            {item.ativo ? <X aria-hidden /> : <Undo2 aria-hidden />}
                            {item.ativo ? "Tirar do formulário" : "Voltar ao formulário"}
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

      {edicao !== null ? <ItemDialog nome={edicao === "novo" ? null : edicao} onFechar={() => setEdicao(null)} /> : null}
    </>
  );
}

function ItemDialog({ nome, onFechar }: { nome: string | null; onFechar: () => void }) {
  return (
    <EntityDialog
      titulo={nome ? `Renomear ${nome}` : "Novo item de vistoria"}
      descricao={nome ? "O novo nome vale também nas vistorias já registradas." : "O item passa a aparecer no formulário de vistoria."}
      botao={nome ? "Salvar" : "Cadastrar item"}
      campos={[{ id: "nome", rotulo: "Nome do item", valor: nome ?? "", dica: "Ex.: Caixa de som" }]}
      onSalvar={(v) => {
        const resultado = nome ? renomearItemVistoria(nome, v.nome) : criarItemVistoria(v.nome);
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    />
  );
}
