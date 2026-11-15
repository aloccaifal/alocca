"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";

import { InfoNote } from "@/components/salas/info-note";
import { Notice } from "@/components/salas/notice";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { Sala } from "../allocation/rooms-data";
import {
  registrarVistoriaSala,
  salvarRascunhoVistoria,
  useBlocos,
  useCatalogo,
  useRascunhosVistoria,
  useSalas,
} from "../registry/registry-store";

import {
  avisoCapacidade,
  cadeirasEmUso,
  conferirVistoria,
  situacaoItem,
  type MedidaParcial,
} from "./inspection-logic";
import { explicacoesVistoria } from "./inspection-data";

const numero = (v: string): number | null =>
  v === "" ? null : Math.max(0, Number(v) || 0);

const SEMESTRE = "2026.1";

/**
 * A sala que a rota pediu, resolvida na loja viva: sala cadastrada nesta sessão
 * tem a mesma tela que sala do fixture, e sala que não existe diz isso em vez de
 * abrir um formulário no vazio.
 */
export function RoomInspection({ slug }: { slug: string }) {
  const salas = useSalas();
  const blocos = useBlocos();
  const sala = salas.find((s) => s.codigo === slug.toUpperCase());

  if (!sala) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tom="atencao" titulo="Sala que não está cadastrada.">
          {`Não há a sala ${slug} no cadastro. Vistoria se faz sala por sala — volte à lista e escolha uma sala.`}
        </Notice>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          asChild
        >
          <Link href="/preparacao/vistoria">Voltar à vistoria</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Vistoria da {sala.codigo} · {SEMESTRE}
          </h1>
          <p className="pt-1 text-sm text-muted-foreground">
            {blocos[sala.bloco] ?? sala.bloco} · {sala.andar} ·{" "}
            {sala.vistoria
              ? `última concluída em ${sala.vistoria}`
              : "ainda não vistoriada neste semestre"}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/preparacao/vistoria">Voltar</Link>
        </Button>
      </div>
      <InspectionForm sala={sala} />
    </div>
  );
}

/**
 * Vistoriar uma sala: contar cadeiras e conferir item por item. A contagem é
 * conferida enquanto se escreve — soma maior que o presente, unidade não verificada
 * e falta do total aparecem antes de gravar, porque depois entram na alocação.
 */
export function InspectionForm({ sala }: { sala: Sala }) {
  const router = useRouter();
  const catalogo = useCatalogo().filter((i) => i.ativo);
  const rascunho = useRascunhosVistoria()[sala.codigo];

  const [medida, setMedida] = useState<MedidaParcial>(() => {
    if (rascunho) {
      return {
        cadeirasTotal: rascunho.cadeirasTotal,
        cadeirasProblema: rascunho.cadeirasProblema,
        observacoes: rascunho.observacoes,
        itens: rascunho.itens,
      };
    }
    return {
      cadeirasTotal: sala.cadeiras,
      cadeirasProblema: 0,
      observacoes: sala.observacoes,
      itens: Object.fromEntries(
        catalogo.map((item) => [
          item.nome,
          sala.medicao[item.nome] ?? {
            total: 0,
            problema: 0,
            naoVerificado: 0,
            observacao: "",
          },
        ]),
      ),
    };
  });
  const [aviso, setAviso] = useState<string | null>(null);

  const conferencia = conferirVistoria(medida);
  const capacidade = avisoCapacidade(
    medida.cadeirasTotal,
    medida.cadeirasProblema,
    sala.cadeiras,
  );

  function escreverItem(
    nome: string,
    campo: "total" | "problema" | "naoVerificado",
    valor: string,
  ) {
    setMedida((atual) => ({
      ...atual,
      itens: {
        ...atual.itens,
        [nome]: {
          ...(atual.itens[nome] ?? {
            total: 0,
            problema: 0,
            naoVerificado: 0,
            observacao: "",
          }),
          [campo]: numero(valor) ?? 0,
        },
      },
    }));
  }

  return (
    <div className="flex flex-col gap-5">
      {rascunho ? (
        <Notice tom="info" titulo={`Rascunho salvo em ${rascunho.em}.`}>
          {explicacoesVistoria.concluir}
        </Notice>
      ) : null}

      <SectionCard>
        <SectionTitle
          titulo="Cadeiras"
          info={{
            assunto: "capacidade",
            texto: explicacoesVistoria.capacidade,
          }}
        />
        <div className="grid gap-3.5 px-6 pb-5 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="cad-total">Total presente</Label>
            <Input
              id="cad-total"
              type="number"
              min={0}
              value={medida.cadeirasTotal ?? ""}
              onChange={(e) =>
                setMedida((atual) => ({
                  ...atual,
                  cadeirasTotal: numero(e.target.value),
                }))
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cad-problema">Com problema</Label>
            <Input
              id="cad-problema"
              type="number"
              min={0}
              value={medida.cadeirasProblema}
              onChange={(e) =>
                setMedida((atual) => ({
                  ...atual,
                  cadeirasProblema: numero(e.target.value) ?? 0,
                }))
              }
            />
          </div>
          <div className="grid gap-1.5">
            <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
              Em condições de uso
              <InfoNote
                assunto="condições de uso"
                texto={explicacoesVistoria.condicoes}
              />
            </span>
            <b className="pt-1 text-[20px] tabular-nums">
              {cadeirasEmUso(medida.cadeirasTotal, medida.cadeirasProblema) ??
                "—"}
            </b>
          </div>

          <div className="sm:col-span-3">
            <Notice tom={capacidade.tom}>{capacidade.texto}</Notice>
          </div>

          <div className="grid gap-1.5 sm:col-span-3">
            <Label htmlFor="cad-obs">Observações</Label>
            <textarea
              id="cad-obs"
              rows={2}
              value={medida.observacoes}
              placeholder="Ex.: duas cadeiras sem encosto"
              onChange={(e) =>
                setMedida((atual) => ({
                  ...atual,
                  observacoes: e.target.value,
                }))
              }
              className="rounded-lg border border-border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo="Itens de vistoria"
          descricao="Informe quantas unidades há de cada item e quantas estão com problema. Total presente = em condições de uso + com problema + não verificados."
          acao={
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/preparacao/cadastros?aba=catalogo">Catálogo</Link>
            </Button>
          }
        />
        {catalogo.length === 0 ? (
          <p className="px-6 pb-5 text-sm text-muted-foreground">
            Nenhum item no catálogo. Cadastre o que a vistoria deve conferir.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[24%]">Item</TableHead>
                <TableHead className="w-[14%]">Total presente</TableHead>
                <TableHead className="w-[14%]">Com problema</TableHead>
                <TableHead className="w-[16%]">Não verificados</TableHead>
                <TableHead className="w-[14%]">Em condições de uso</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {catalogo.map((item) => {
                const m = medida.itens[item.nome] ?? {
                  total: 0,
                  problema: 0,
                  naoVerificado: 0,
                  observacao: "",
                };
                const emUso = m.total - m.problema - m.naoVerificado;
                const situacao = situacaoItem(m);
                return (
                  <Fragment key={item.nome}>
                    <TableRow
                      className={
                        conferencia.erros.includes(item.nome)
                          ? "bg-destructive-bg/60"
                          : undefined
                      }
                    >
                      <TableCell className="font-semibold">
                        {item.nome}
                      </TableCell>
                      {(["total", "problema", "naoVerificado"] as const).map(
                        (campo) => (
                          <TableCell key={campo}>
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${campo === "total" ? `Total presente de ${item.nome}` : campo === "problema" ? `${item.nome} com problema` : `${item.nome} não verificados`}`}
                              value={m[campo]}
                              className="w-[86px] tabular-nums"
                              onChange={(e) =>
                                escreverItem(item.nome, campo, e.target.value)
                              }
                            />
                          </TableCell>
                        ),
                      )}
                      <TableCell className="tabular-nums">
                        {m.total ? Math.max(emUso, 0) : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusChip tom={situacao.tom}>
                          {situacao.rotulo}
                        </StatusChip>
                      </TableCell>
                    </TableRow>
                    {m.problema > 0 ? (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <Label
                            htmlFor={`obs-${item.nome}`}
                            className="text-sm"
                          >
                            Problema observado em {item.nome.toLowerCase()}
                          </Label>
                          <Input
                            id={`obs-${item.nome}`}
                            value={m.observacao}
                            placeholder="Descreva o problema e qual unidade (ex.: a perto da porta)"
                            onChange={(e) =>
                              setMedida((atual) => ({
                                ...atual,
                                itens: {
                                  ...atual.itens,
                                  [item.nome]: {
                                    ...m,
                                    observacao: e.target.value,
                                  },
                                },
                              }))
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {aviso ? (
        <Notice tom="critico" titulo="A vistoria não foi gravada.">
          {aviso}
        </Notice>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-card px-4 py-3 shadow-sm">
        <span className="text-sm font-medium">
          {conferencia.erros.length ? (
            <span className="text-destructive">{conferencia.bloqueio}</span>
          ) : conferencia.naoVerificadas ? (
            <span className="text-warning">
              {conferencia.naoVerificadas}{" "}
              {conferencia.naoVerificadas === 1
                ? "unidade não verificada"
                : "unidades não verificadas"}
            </span>
          ) : medida.cadeirasTotal == null ? (
            <span className="text-muted-foreground">
              Falta o total de cadeiras.
            </span>
          ) : (
            <span className="text-success">Tudo conferido.</span>
          )}
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" asChild>
            <Link href="/preparacao/vistoria">Cancelar</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const r = salvarRascunhoVistoria(sala.codigo, medida);
              if (r.ok) router.push("/preparacao/vistoria");
              else setAviso(r.motivo);
            }}
          >
            Salvar rascunho
          </Button>
          <Button
            type="button"
            disabled={Boolean(conferencia.bloqueio)}
            title={conferencia.bloqueio ?? undefined}
            onClick={() => {
              const r = registrarVistoriaSala(sala.codigo, medida);
              if (r.ok) router.push("/preparacao/vistoria");
              else setAviso(r.motivo);
            }}
          >
            Concluir vistoria
          </Button>
        </div>
      </div>
    </div>
  );
}
