"use client";

import { EntityDialog } from "@/components/salas/entity-dialog";

import { criarPapel, papeisAtuais } from "./user-store";

/**
 * Criar papel. Ninguém começa do zero: a pessoa escolhe de quem copiar e ajusta
 * o resto na matriz. O nome não se repete porque papel repetido é permissão
 * ambígua — ninguém saberia qual dos dois vale.
 */
export function NewRoleDialog({ onFechar }: { onFechar: () => void }) {
  return (
    <EntityDialog
      titulo="Novo papel"
      descricao="Depois de criar, ajuste as permissões na tabela e atribua o papel aos usuários."
      botao="Criar papel"
      campos={[
        { id: "nome", rotulo: "Nome do papel", dica: "Ex.: consulta" },
        {
          id: "descricao",
          rotulo: "Descrição",
          opcional: true,
          dica: "O que esse papel faz",
        },
        {
          id: "base",
          rotulo: "Começar com as permissões de",
          valor: "consulta",
          tipo: "select",
          opcoes: [
            { valor: "consulta", rotulo: "Só consulta, fora a Administração" },
            { valor: "nada", rotulo: "Nenhuma permissão" },
            ...papeisAtuais().map((p) => ({
              valor: `papel:${p.nome}`,
              rotulo: p.nome,
            })),
          ],
        },
      ]}
      onSalvar={(v) => {
        const r = criarPapel({
          nome: v.nome,
          descricao: v.descricao ?? "",
          base: v.base ?? "consulta",
        });
        return r.motivo || null;
      }}
      onFechar={onFechar}
    />
  );
}
