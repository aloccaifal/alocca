"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { historico, type ListaPaginada } from "@aloca/contracts";

import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { type FiltrosDoHistorico, urlDoHistorico } from "./history-filters";

/** O histórico é lido na hora do campus, como o serviço conta o período (A11). */
const HORA_DO_CAMPUS = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Maceio",
  dateStyle: "short",
  timeStyle: "short",
});

const TIPOS = (Object.entries(historico.ENTIDADES) as [historico.Entidade, { rotulo: string }][]).sort(([, a], [, b]) =>
  a.rotulo.localeCompare(b.rotulo, "pt-BR"),
);

/** O antes e o depois de cada campo, como o serviço os devolve. Os três primeiros bastam para reconhecer o registro. */
function resumoDosCampos(entrada: historico.EntradaDoHistorico): string[] {
  // O id do registro já está na coluna Registro, pelo nome; repetido aqui, só ocupa linha.
  const todos = entrada.campos.filter((c) => c.campo !== "id");
  const campos = todos.slice(0, 3).map((c) => `${c.rotulo}: ${c.antesTexto} → ${c.depoisTexto}`);
  if (todos.length > 3) campos.push(`e mais ${todos.length - 3}`);
  return campos;
}

const seletor =
  "h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Todas as alterações registradas, para a Administração saber quem fez cada uma e quando (UC50, RF124). */
export function HistoryTab({
  filtros,
  lista,
  usuarios,
  erro,
}: {
  filtros: FiltrosDoHistorico;
  /** A página do serviço; nula quando a leitura foi recusada. */
  lista: ListaPaginada<historico.EntradaDoHistorico> | null;
  usuarios: { id: number; nome: string }[];
  erro?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  function ir(proximos: Partial<FiltrosDoHistorico>) {
    // Mudar um filtro volta à primeira página; só a paginação diz a página.
    const novos = { ...filtros, pagina: 1, ...proximos };
    for (const chave of Object.keys(novos) as (keyof FiltrosDoHistorico)[]) {
      if (novos[chave] === undefined || novos[chave] === "") delete novos[chave];
    }
    router.replace(`${pathname}?${urlDoHistorico(novos)}`, { scroll: false });
  }

  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / lista.porPagina)) : 1;
  const pagina = lista?.pagina ?? filtros.pagina;

  return (
    <SectionCard>
      <SectionTitle
        titulo="Histórico de alterações"
        descricao="Toda inclusão, alteração e exclusão fica registrada com o usuário, a data e a hora. Busque um registro para saber quem o alterou, ou filtre por usuário para ver o que ele fez."
      />

      <div className="flex flex-wrap items-end gap-3 border-b px-4 pb-3.5">
        <form
          role="search"
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const texto = String(new FormData(e.currentTarget).get("registro") ?? "").trim();
            ir({ registroId: texto || undefined });
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium">
            Registro
            <input
              key={filtros.registroId ?? ""}
              name="registro"
              defaultValue={filtros.registroId ?? ""}
              placeholder="Chave do registro"
              className={`${seletor} w-44`}
            />
          </label>
          <Button type="submit" variant="outline" size="sm" className="h-9" aria-label="Buscar registro">
            <Search />
          </Button>
        </form>

        <label className="flex flex-col gap-1 text-xs font-medium">
          Usuário
          <select
            className={seletor}
            value={filtros.usuarioId ?? ""}
            onChange={(e) => ir({ usuarioId: e.target.value ? Number(e.target.value) : undefined })}
          >
            <option value="">Todos os usuários</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium">
          Tipo de registro
          <select
            className={seletor}
            value={filtros.entidade ?? ""}
            onChange={(e) => ir({ entidade: (e.target.value || undefined) as historico.Entidade | undefined })}
          >
            <option value="">Todos os tipos</option>
            {TIPOS.map(([chave, { rotulo }]) => (
              <option key={chave} value={chave}>
                {rotulo}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium">
          Ação
          <select
            className={seletor}
            value={filtros.acao ?? ""}
            onChange={(e) => ir({ acao: (e.target.value || undefined) as historico.Acao | undefined })}
          >
            <option value="">Todas as ações</option>
            {historico.ACOES.map((a) => (
              <option key={a} value={a}>
                {historico.ROTULO_DA_ACAO[a]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium">
          De
          <input type="date" className={seletor} value={filtros.de ?? ""} max={filtros.ate} onChange={(e) => ir({ de: e.target.value || undefined })} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Até
          <input type="date" className={seletor} value={filtros.ate ?? ""} min={filtros.de} onChange={(e) => ir({ ate: e.target.value || undefined })} />
        </label>

        {lista ? (
          <span className="ml-auto pb-2 text-xs text-muted-foreground">
            {lista.total === 1 ? "1 alteração" : `${lista.total} alterações`}
          </span>
        ) : null}
      </div>

      {!lista ? (
        <div className="p-4">
          <Notice tom="critico" titulo="Não deu para ler o histórico.">
            {erro ?? "Tente de novo."}
          </Notice>
        </div>
      ) : lista.itens.length === 0 ? (
        <EmptyState titulo="Nenhuma alteração encontrada" texto="Mude a busca ou os filtros." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data e hora</TableHead>
                <TableHead>Usuário</TableHead>
                <TableHead>Alteração</TableHead>
                <TableHead>Registro</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.itens.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap tabular-nums">{HORA_DO_CAMPUS.format(new Date(e.em))}</TableCell>
                  <TableCell className="font-semibold">{e.usuario.nome}</TableCell>
                  <TableCell>
                    <div className="grid gap-0.5">
                      <span>{historico.ROTULO_DA_ACAO[e.acao]}</span>
                      {e.detalhe ? <span className="text-xs text-muted-foreground">{e.detalhe}</span> : null}
                      {resumoDosCampos(e).map((linha) => (
                        <span key={linha} className="text-xs text-muted-foreground">
                          {linha}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    {e.rotulo} {e.identificacao}
                    {/* A busca por registro é pela chave do banco: ela aparece quando o nome não é ela. */}
                    {e.identificacao !== e.registroId ? (
                      <span className="block text-xs text-muted-foreground">chave {e.registroId}</span>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {totalPaginas > 1 ? (
            <div className="flex items-center justify-end gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Página anterior"
                disabled={pagina <= 1}
                onClick={() => ir({ pagina: pagina - 1 })}
              >
                <ChevronLeft />
              </Button>
              <span>
                Página {pagina} de {totalPaginas}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Próxima página"
                disabled={pagina >= totalPaginas}
                onClick={() => ir({ pagina: pagina + 1 })}
              >
                <ChevronRight />
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}
