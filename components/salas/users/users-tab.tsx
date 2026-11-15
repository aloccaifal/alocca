"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, UserRoundSearch } from "lucide-react";
import { cn } from "cn";

import { ColumnsMenu } from "@/components/salas/columns-menu";
import { EmptyState } from "@/components/salas/empty-state";
import { Pagination } from "@/components/salas/pagination";
import { SectionCard } from "@/components/salas/section-card";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { faixaPaginacao, paginaDe } from "../pagination-logic";

import { iniciaisNome, type Usuario } from "./user-data";
import { papeisDoUsuario, useUsuarios } from "./user-store";
import { compararTexto, proximaOrdem, type Ordem } from "./users-logic";

const OPCOES_POR_PAGINA = [10, 25, 50];

/* Nome e Ações sempre aparecem; o resto a pessoa liga e desliga no rodapé. */
const COLUNAS_OPCIONAIS = [
  { coluna: "login", rotulo: "Usuário" },
  { coluna: "ramal", rotulo: "Ramal" },
  { coluna: "papeis", rotulo: "Papéis" },
  { coluna: "situacao", rotulo: "Situação" },
];

/** O círculo com as iniciais — o mesmo do canto superior direito. */
function Avatar({ nome }: { nome: string }) {
  return (
    <span
      aria-hidden
      className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent text-[13px] font-bold text-sidebar"
    >
      {iniciaisNome(nome)}
    </span>
  );
}

/**
 * As contas do sistema. O login é o da conta institucional e não se inventa:
 * é ele que a pessoa digita para entrar. O papel define o que ela consegue
 * fazer em cada área, por isso aparece escrito na linha — e é aqui que se troca.
 */
export function UsersTab({
  podeEditar,
  onEditarPapeis,
}: {
  podeEditar: boolean;
  onEditarPapeis: (usuario: Usuario) => void;
}) {
  const usuarios = useUsuarios();
  const [ordem, setOrdem] = useState<Ordem | null>({
    coluna: "nome",
    direcao: "asc",
  });
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const [ocultas, setOcultas] = useState<Record<string, boolean>>({});

  const emOrdem = useMemo(() => {
    if (!ordem) return usuarios;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    return [...usuarios].sort((a, b) => {
      if (ordem.coluna === "ramal")
        return compararTexto(a.ramal, b.ramal) * sinal;
      if (ordem.coluna === "papeis")
        return compararTexto(a.papeis.join(" "), b.papeis.join(" ")) * sinal;
      if (ordem.coluna === "situacao")
        return (
          ((a.ativo ? 0 : 1) - (b.ativo ? 0 : 1)) * sinal ||
          compararTexto(a.nome, b.nome)
        );
      if (ordem.coluna === "login")
        return compararTexto(a.login, b.login) * sinal;
      return compararTexto(a.nome, b.nome) * sinal;
    });
  }, [usuarios, ordem]);

  const paginaResultado = paginaDe(emOrdem, pagina, porPagina);

  const cabecalho = (coluna: Ordem["coluna"], rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={
        ordem?.coluna === coluna
          ? ordem.direcao === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
      >
        {rotulo}
        <span
          className={cn(
            "inline-flex opacity-50",
            ordem?.coluna === coluna && "opacity-100",
          )}
        >
          {ordem?.coluna !== coluna ? (
            <ArrowUpDown className="size-3.5" aria-hidden />
          ) : ordem.direcao === "desc" ? (
            <ArrowDown className="size-3.5" aria-hidden />
          ) : (
            <ArrowUp className="size-3.5" aria-hidden />
          )}
        </span>
      </button>
    </TableHead>
  );

  return (
    <SectionCard>
      {emOrdem.length === 0 ? (
        <EmptyState
          titulo="Nenhum usuário cadastrado"
          texto="Cadastre a conta ou traga a planilha com as contas do D.A.A."
          icone={UserRoundSearch}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {cabecalho("nome", "Nome")}
              {!ocultas.login && cabecalho("login", "Usuário")}
              {!ocultas.ramal && cabecalho("ramal", "Ramal")}
              {!ocultas.papeis && cabecalho("papeis", "Papéis")}
              {!ocultas.situacao && cabecalho("situacao", "Situação")}
              <TableHead className="w-[150px] text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginaResultado.itens.map((u) => (
              <TableRow key={u.login}>
                <TableCell>
                  <span className="flex items-center gap-2.5">
                    <Avatar nome={u.nome} />
                    <b className="font-semibold">{u.nome}</b>
                  </span>
                </TableCell>
                {!ocultas.login && (
                  <TableCell>
                    <span className="font-mono text-[13px]">{u.login}</span>
                  </TableCell>
                )}
                {!ocultas.ramal && (
                  <TableCell className="tabular-nums">{u.ramal}</TableCell>
                )}
                {!ocultas.papeis && (
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      {papeisDoUsuario(u).map((p) => (
                        <StatusChip key={p.nome} tom={p.nome === "Administrador" ? "info" : "ok"}>
                          {p.nome}
                        </StatusChip>
                      ))}
                    </span>
                  </TableCell>
                )}
                {!ocultas.situacao && (
                  <TableCell>
                    {u.ativo ? (
                      <StatusChip tom="ok">Ativo</StatusChip>
                    ) : (
                      <StatusChip>Inativo</StatusChip>
                    )}
                  </TableCell>
                )}
                <TableCell className="text-right">
                  {podeEditar ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditarPapeis(u)}
                    >
                      Editar papéis
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Pagination
        porPagina={porPagina}
        opcoes={OPCOES_POR_PAGINA}
        onPorPagina={(n) => {
          setPorPagina(n);
          setPagina(1);
        }}
        onPagina={setPagina}
        paginaAtual={paginaResultado.paginaAtual}
        totalPaginas={paginaResultado.totalPaginas}
        faixa={faixaPaginacao(paginaResultado)}
      >
        <ColumnsMenu
          colunas={COLUNAS_OPCIONAIS}
          ocultas={ocultas}
          onMudar={setOcultas}
        />
      </Pagination>
    </SectionCard>
  );
}
