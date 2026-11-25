"use client";

import type { administracao } from "@aloca/contracts";

import { EntityDialog } from "@/components/shared/entity-dialog";

import type { AcoesDePapeis } from "./roles-tab";

/** O papel novo começa com as permissões escolhidas; depois ajusta-se na matriz (UC49). */
export function NewRoleDialog({
  papeis,
  acoes,
  onFechar,
}: {
  papeis: administracao.PapelDaLista[];
  acoes: AcoesDePapeis;
  onFechar: () => void;
}) {
  return (
    <EntityDialog
      titulo="Novo papel"
      descricao="Depois de criar, ajuste as permissões na tabela e atribua o papel aos usuários."
      botao="Criar papel"
      campos={[
        { id: "nome", rotulo: "Nome do papel", dica: "Ex.: consulta" },
        { id: "descricao", rotulo: "Descrição", opcional: true, dica: "O que esse papel faz" },
        {
          id: "base",
          rotulo: "Começar com as permissões de",
          valor: "consultar",
          tipo: "select",
          opcoes: [
            { valor: "consultar", rotulo: "Só consulta, fora a Administração" },
            { valor: "nada", rotulo: "Nenhuma permissão" },
            ...papeis.map((p) => ({ valor: `papel:${p.id}`, rotulo: p.nome })),
          ],
        },
      ]}
      onSalvar={async (v) => {
        const base: administracao.IncluirPapel["base"] = v.base?.startsWith("papel:")
          ? { tipo: "copiar", papelId: Number(v.base.slice("papel:".length)) }
          : v.base === "nada"
            ? { tipo: "nada" }
            : { tipo: "consultar" };
        try {
          const r = await acoes.incluirPapel({ nome: v.nome, descricao: v.descricao?.trim() || null, base });
          return r.ok ? null : r.motivo;
        } catch {
          return "Falha ao gravar no banco.";
        }
      }}
      onFechar={onFechar}
    />
  );
}
