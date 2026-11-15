"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/salas/empty-state";
import { Notice } from "@/components/salas/notice";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  AREA_ADMIN,
  AREAS,
  PAPEL_ADMIN,
  ROTULO_PERMISSAO,
  celulaFixa,
  explicacoesUsuarios,
  qtd,
  type NivelPermissao,
  type Papel,
} from "./user-data";
import {
  definirPermissao,
  excluirPapel,
  motivoNaoExcluirPapel,
  usuariosComPapel,
  usePapeis,
  usePermissoes,
  usePode,
} from "./user-store";

const NIVELS: NivelPermissao[] = ["", "C", "CA"];
/** Radix não aceita item com valor vazio: "Sem acesso" entra por este nome. */
const SEM_ACESSO = "nenhum";
const valorNaLista = (n: NivelPermissao) => n || SEM_ACESSO;
const nivelDaLista = (v: string): NivelPermissao =>
  v === SEM_ACESSO ? "" : (v as NivelPermissao);

/** O tom do selo acompanha o tamanho do acesso, não a área. */
function tomDoNivel(nivel: NivelPermissao) {
  return nivel === "CA" ? "ok" : nivel === "C" ? "info" : ("neutro" as const);
}

/** O fundo do seletor diz o que a célula vale, sem precisar abrir a lista. */
function fundoDoNivel(nivel: NivelPermissao): string {
  return nivel === "CA"
    ? "bg-success-bg"
    : nivel === "C"
      ? "bg-info-bg"
      : "bg-card";
}

/**
 * Papéis e o que cada um pode fazer em cada área. A matriz é a fonte do que o
 * sistema deixa alterar: mexer aqui muda o que a pessoa consegue fazer na hora,
 * sem precisar sair e voltar.
 */
export function RolesTab() {
  const papeis = usePapeis();
  const permissoes = usePermissoes();
  const podeEditar = usePode(AREA_ADMIN, "A");
  const [confirmacao, setConfirmacao] = useState<{
    papel: Papel;
    gatilho: HTMLButtonElement;
  } | null>(null);

  return (
    <>
      {!podeEditar ? (
        <Notice tom="info">
          Só quem tem permissão de alterar a Administração muda papéis e
          permissões.
        </Notice>
      ) : null}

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
                <TableHead key={p.nome} className="text-center font-medium">
                  {p.nome}
                  <span className="block text-[11.5px] font-medium text-muted-foreground">
                    {qtd(
                      usuariosComPapel(p.nome).length,
                      "usuário",
                      "usuários",
                    )}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {AREAS.map((area) => (
              <TableRow key={area}>
                <TableCell className="font-semibold">{area}</TableCell>
                {papeis.map((p) => {
                  const nivel = permissoes[area]?.[p.nome] ?? "";
                  const fixa = celulaFixa(area, p.nome);
                  if (fixa || !podeEditar)
                    return (
                      <TableCell key={p.nome} className="text-center">
                        <StatusChip tom={tomDoNivel(nivel)}>
                          {ROTULO_PERMISSAO[nivel]}
                        </StatusChip>
                        {fixa ? (
                          <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                            fixo, para ninguém perder o acesso
                          </span>
                        ) : null}
                      </TableCell>
                    );
                  return (
                    <TableCell key={p.nome} className="text-center">
                      <Select
                        value={valorNaLista(nivel)}
                        onValueChange={(v) =>
                          definirPermissao(area, p.nome, nivelDaLista(v))
                        }
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={`${p.nome}, ${area}`}
                          className={`w-[168px] ${fundoDoNivel(nivel)}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {NIVELS.map((n) => (
                            <SelectItem
                              key={valorNaLista(n)}
                              value={valorNaLista(n)}
                            >
                              {ROTULO_PERMISSAO[n]}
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
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo="Papéis"
          descricao="Um papel é um conjunto de permissões. O usuário recebe o papel e passa a poder fazer o que ele permite."
          info={{ assunto: "papel", texto: explicacoesUsuarios.papel }}
        />
        {papeis.length === 0 ? (
          <EmptyState
            titulo="Nenhum papel cadastrado"
            texto="Crie o primeiro papel para poder dar acesso a alguém."
            icone={ShieldCheck}
          />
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
              {papeis.map((p) => {
                const comOPapel = usuariosComPapel(p.nome);
                return (
                  <TableRow key={p.nome}>
                    <TableCell className="font-semibold">{p.nome}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.descricao}
                    </TableCell>
                    <TableCell>
                      {comOPapel.length ? (
                        comOPapel.map((u) => u.nome.split(" ")[0]).join(", ")
                      ) : (
                        <span className="text-muted-foreground">nenhum</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {podeEditar && p.nome !== PAPEL_ADMIN ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={(e) =>
                            setConfirmacao({ papel: p, gatilho: e.currentTarget })
                          }
                        >
                          Excluir
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {confirmacao ? (
        <ConfirmarExclusao
          papel={confirmacao.papel}
          gatilho={confirmacao.gatilho}
          onFechar={() => setConfirmacao(null)}
        />
      ) : null}
    </>
  );
}

/**
 * Excluir papel só quando ninguém o tem: papel com usuário é a pessoa perdendo o
 * acesso sem saber por quê. O motivo da recusa fica escrito na caixa.
 *
 * A caixa desmonta junto com a linha, então o foco não volta sozinho: ele volta
 * para o botão que a abriu, senão quem usa teclado perde o lugar na tabela.
 */
function ConfirmarExclusao({
  papel,
  gatilho,
  onFechar,
}: {
  papel: Papel;
  gatilho: HTMLButtonElement;
  onFechar: () => void;
}) {
  const bloqueio = motivoNaoExcluirPapel(papel.nome);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          gatilho.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Excluir o papel {papel.nome}?</DialogTitle>
          <DialogDescription>
            {bloqueio
              ? "Ainda há o que resolver antes de excluir."
              : "Nenhum usuário tem esse papel. A exclusão não pode ser desfeita."}
          </DialogDescription>
        </DialogHeader>

        {bloqueio ? (
          <Notice tom="critico" titulo="Não dá para excluir.">
            {bloqueio}
          </Notice>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          {!bloqueio ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                excluirPapel(papel.nome);
                onFechar();
              }}
            >
              Excluir papel
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
