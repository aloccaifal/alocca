"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { administracao, AREAS, type Area, type Nivel, NIVEIS, ROTULO_DA_AREA, ROTULO_DO_NIVEL } from "@aloca/contracts";

import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Resultado } from "@/lib/server/resultado";

import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { explicacoesUsuarios, qtd } from "./user-data";

type Papel = administracao.PapelDaLista;

export type AcoesDePapeis = {
  incluirPapel: (pedido: administracao.IncluirPapel) => Promise<Resultado<Papel>>;
  alterarPapel: (pedido: administracao.AlterarPapel) => Promise<Resultado<Papel>>;
  excluirPapel: (id: number) => Promise<Resultado<void>>;
  definirPermissao: (pedido: administracao.DefinirPermissao) => Promise<Resultado<Papel>>;
};

function tomDoNivel(nivel: Nivel) {
  return nivel === "consultar_e_alterar" ? "ok" : nivel === "consultar" ? "info" : ("neutro" as const);
}

function fundoDoNivel(nivel: Nivel): string {
  return nivel === "consultar_e_alterar" ? "bg-success-bg" : nivel === "consultar" ? "bg-info-bg" : "bg-card";
}

/** Os papéis do banco e o que cada um pode em cada área (UC49). Quem tem mais de um papel soma as permissões. */
export function RolesTab({ papeis, podeEditar, acoes }: { papeis: Papel[]; podeEditar: boolean; acoes: AcoesDePapeis }) {
  const [aExcluir, setAExcluir] = useState<Papel | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  async function definir(papelId: number, area: Area, nivel: Nivel) {
    try {
      const r = await acoes.definirPermissao({ papelId, area, nivel });
      setRecusa(r.ok ? null : r.motivo);
    } catch {
      setRecusa("Falha ao gravar no banco.");
    }
  }

  return (
    <>
      {!podeEditar ? <Notice tom="info">Só quem tem permissão de alterar a Administração muda papéis e permissões.</Notice> : null}

      <SectionCard>
        <SectionTitle
          titulo="O que cada papel pode fazer"
          descricao="Escolha, para cada área, se o papel pode consultar ou também alterar. Quem tem mais de um papel soma as permissões."
          info={{ assunto: "matriz de permissões", texto: explicacoesUsuarios.matriz }}
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Área</TableHead>
              {papeis.map((p) => (
                <TableHead key={p.id} className="text-center font-medium">
                  {p.nome}
                  <span className="block text-[11.5px] font-medium text-muted-foreground">{qtd(p.usuarios.length, "usuário", "usuários")}</span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {AREAS.map((area) => (
              <TableRow key={area}>
                <TableCell className="font-semibold">{ROTULO_DA_AREA[area]}</TableCell>
                {papeis.map((p) => {
                  const nivel = p.permissoes[area];
                  const fixa = administracao.celulaFixa(p.nome, area);
                  if (fixa || !podeEditar)
                    return (
                      <TableCell key={p.id} className="text-center">
                        <StatusChip tom={tomDoNivel(nivel)}>{ROTULO_DO_NIVEL[nivel]}</StatusChip>
                        {fixa ? <span className="mt-0.5 block text-[11.5px] text-muted-foreground">fixo, para ninguém perder o acesso</span> : null}
                      </TableCell>
                    );
                  return (
                    <TableCell key={p.id} className="text-center">
                      <Select value={nivel} onValueChange={(v) => void definir(p.id, area, v as Nivel)}>
                        <SelectTrigger size="sm" aria-label={`${p.nome}, ${ROTULO_DA_AREA[area]}`} className={`w-[168px] ${fundoDoNivel(nivel)}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {NIVEIS.map((n) => (
                            <SelectItem key={n} value={n}>
                              {ROTULO_DO_NIVEL[n]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {recusa ? (
          <div className="px-4 pb-4">
            <Recusa>{recusa}</Recusa>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo="Papéis"
          descricao="Um papel é um conjunto de permissões. O usuário recebe o papel e passa a poder fazer o que ele permite."
          info={{ assunto: "papel", texto: explicacoesUsuarios.papel }}
        />
        {papeis.length === 0 ? (
          <EmptyState titulo="Nenhum papel cadastrado" texto="Crie o primeiro papel para poder dar acesso a alguém." icone={ShieldCheck} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[18%]">Papel</TableHead>
                <TableHead className="w-[38%]">Descrição</TableHead>
                <TableHead className="w-[28%]">Usuários</TableHead>
                <TableHead className="w-[120px] text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {papeis.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-semibold">{p.nome}</TableCell>
                  <TableCell className="text-muted-foreground">{p.descricao}</TableCell>
                  <TableCell>
                    {p.usuarios.length ? p.usuarios.map((u) => u.nome.split(" ")[0]).join(", ") : <span className="text-muted-foreground">nenhum</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    {podeEditar && !p.fixo ? (
                      <Button type="button" variant="destructive" size="sm" onClick={() => setAExcluir(p)}>
                        Excluir
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {aExcluir ? <ConfirmarExclusao papel={aExcluir} acoes={acoes} onFechar={() => setAExcluir(null)} /> : null}
    </>
  );
}

function ConfirmarExclusao({ papel, acoes, onFechar }: { papel: Papel; acoes: AcoesDePapeis; onFechar: () => void }) {
  const { gravando, recusa, gravar } = useGravacao();
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir o papel {papel.nome}?</DialogTitle>
          <DialogDescription>
            {papel.usuarios.length
              ? `${qtd(papel.usuarios.length, "usuário tem", "usuários têm")} esse papel: tire o papel deles antes.`
              : "Nenhum usuário tem esse papel. A exclusão não pode ser desfeita."}
          </DialogDescription>
        </DialogHeader>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={gravando}
            onClick={async () => {
              const r = await gravar(() => acoes.excluirPapel(papel.id));
              if (r.ok) onFechar();
            }}
          >
            Excluir papel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
