"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";

import { InfoNote } from "@/components/shared/info-note";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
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

import type { cadastros, vistoria } from "@aloca/contracts";
import type { Resultado } from "@/lib/server/resultado";

import { rotuloData } from "../calendar/calendar-logic";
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

/** A contagem da tela; o semestre é o da tela, que o servidor lê. */
export type ContagemDaVistoria = {
  salaId: number;
  cadeirasPresentes: number | null;
  cadeirasComProblema: number;
  cadeirasNaoVerificadas: number;
  observacoes: string;
  itens: { itemVistoriaId: number; totalPresente: number; comProblema: number; naoVerificados: number; problema: string | null }[];
};

export type AcoesDaVistoria = {
  salvar: (contagem: ContagemDaVistoria) => Promise<Resultado<vistoria.Vistoria>>;
  concluir: (contagem: ContagemDaVistoria) => Promise<Resultado<vistoria.VistoriaConcluida>>;
  descartar: (salaId: number) => Promise<Resultado<void>>;
};

/** A vistoria da sala no semestre da tela, pelo serviço (UC24): rascunho, conclusão e descarte. */
export function RoomInspection({
  sala,
  semestre,
  formulario,
  acoes,
  somenteLeitura = false,
}: {
  sala: cadastros.SalaDaLista;
  semestre: string;
  formulario: vistoria.FormularioDaVistoria;
  acoes: AcoesDaVistoria;
  /** Quem só consulta a vistoria vê a contagem, sem campos para mudar nem botões de gravar (RN45). */
  somenteLeitura?: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Vistoria da {sala.codigo} · {semestre}
          </h1>
          <p className="pt-1 text-sm text-muted-foreground">
            {sala.bloco.nome} · {sala.andar === 0 ? "Térreo" : `${sala.andar}º andar`} ·{" "}
            {sala.ultimaVistoria ? `última concluída em ${rotuloData(sala.ultimaVistoria)}` : "nunca vistoriada"}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/preparacao/vistoria">Voltar</Link>
        </Button>
      </div>
      <InspectionForm sala={sala} formulario={formulario} acoes={acoes} somenteLeitura={somenteLeitura} />
    </div>
  );
}

/** A medida que o formulário abre: a vistoria do semestre, se houver; senão, a capacidade de hoje e nada contado. */
function medidaInicial(formulario: vistoria.FormularioDaVistoria): MedidaParcial {
  const salva = formulario.vistoria;
  return {
    cadeirasTotal: salva ? salva.cadeirasPresentes : formulario.capacidadeAtual,
    cadeirasProblema: salva?.cadeirasComProblema ?? 0,
    observacoes: salva?.observacoes ?? "",
    itens: Object.fromEntries(
      formulario.itens.map((item) => {
        const contado = salva?.itens.find((i) => i.itemVistoriaId === item.id);
        return [
          String(item.id),
          {
            total: contado?.totalPresente ?? 0,
            problema: contado?.comProblema ?? 0,
            naoVerificado: contado?.naoVerificados ?? 0,
            observacao: contado?.problema ?? "",
          },
        ];
      }),
    ),
  };
}

function InspectionForm({
  sala,
  formulario,
  acoes,
  somenteLeitura,
}: {
  sala: cadastros.SalaDaLista;
  formulario: vistoria.FormularioDaVistoria;
  acoes: AcoesDaVistoria;
  somenteLeitura: boolean;
}) {
  const router = useRouter();
  const catalogo = formulario.itens;
  const salva = formulario.vistoria;
  const [medida, setMedida] = useState<MedidaParcial>(() => medidaInicial(formulario));
  const [aviso, setAviso] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  function contagem(): ContagemDaVistoria {
    return {
      salaId: sala.id,
      cadeirasPresentes: medida.cadeirasTotal,
      cadeirasComProblema: medida.cadeirasProblema,
      cadeirasNaoVerificadas: 0,
      observacoes: medida.observacoes,
      itens: catalogo.map((item) => {
        const m = medida.itens[String(item.id)];
        return {
          itemVistoriaId: item.id,
          totalPresente: m?.total ?? 0,
          comProblema: m?.problema ?? 0,
          naoVerificados: m?.naoVerificado ?? 0,
          problema: m?.problema ? m.observacao.trim() || null : null,
        };
      }),
    };
  }

  async function gravar(fazer: () => Promise<Resultado<unknown>>) {
    setGravando(true);
    setAviso(null);
    try {
      const r = await fazer();
      if (r.ok) router.push("/preparacao/vistoria");
      else setAviso(r.motivo);
    } catch {
      setAviso("Falha ao gravar no banco.");
    } finally {
      setGravando(false);
    }
  }

  const conferencia = conferirVistoria(medida);
  const capacidade = avisoCapacidade(medida.cadeirasTotal, medida.cadeirasProblema, formulario.capacidadeAtual);

  function escreverItem(
    chave: string,
    campo: "total" | "problema" | "naoVerificado",
    valor: string,
  ) {
    setMedida((atual) => ({
      ...atual,
      itens: {
        ...atual.itens,
        [chave]: {
          ...(atual.itens[chave] ?? {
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
      {salva?.situacao === "rascunho" ? (
        <Notice tom="info" titulo="Rascunho salvo.">
          {explicacoesVistoria.concluir}
        </Notice>
      ) : salva?.situacao === "concluida" ? (
        <Notice tom="ok" titulo={salva.data ? `Vistoria concluída em ${rotuloData(salva.data)}.` : "Vistoria concluída."}>
          {somenteLeitura ? null : "Concluir de novo troca a contagem deste semestre."}
        </Notice>
      ) : null}
      {somenteLeitura ? (
        <Notice tom="info" titulo="Só consulta.">
          Seus papéis podem ver a vistoria, mas não alterá-la. Se precisar, peça acesso ao administrador.
        </Notice>
      ) : null}

      {/* Desabilitado, o fieldset trava todos os campos de uma vez para quem só consulta. */}
      <fieldset disabled={somenteLeitura} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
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
                  const chave = String(item.id);
                  const m = medida.itens[chave] ?? {
                    total: 0,
                    problema: 0,
                    naoVerificado: 0,
                    observacao: "",
                  };
                  const emUso = m.total - m.problema - m.naoVerificado;
                  const situacao = situacaoItem(m);
                  return (
                    <Fragment key={item.id}>
                      <TableRow
                        className={
                          conferencia.erros.includes(chave)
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
                                  escreverItem(chave, campo, e.target.value)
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
                              htmlFor={`obs-${item.id}`}
                              className="text-sm"
                            >
                              Problema observado em {item.nome.toLowerCase()}
                            </Label>
                            <Input
                              id={`obs-${item.id}`}
                              value={m.observacao}
                              placeholder="Descreva o problema e qual unidade (ex.: a perto da porta)"
                              onChange={(e) =>
                                setMedida((atual) => ({
                                  ...atual,
                                  itens: {
                                    ...atual.itens,
                                    [chave]: {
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
      </fieldset>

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
            <Link href="/preparacao/vistoria">{somenteLeitura ? "Voltar" : "Cancelar"}</Link>
          </Button>
          {somenteLeitura ? null : (
            <>
              {salva?.situacao === "rascunho" ? (
                <Button type="button" variant="ghost" disabled={gravando} onClick={() => void gravar(() => acoes.descartar(sala.id))}>
                  Descartar rascunho
                </Button>
              ) : null}
              <Button type="button" variant="outline" disabled={gravando} onClick={() => void gravar(() => acoes.salvar(contagem()))}>
                Salvar rascunho
              </Button>
              <Button
                type="button"
                disabled={gravando || Boolean(conferencia.bloqueio)}
                title={conferencia.bloqueio ?? undefined}
                onClick={() => void gravar(() => acoes.concluir(contagem()))}
              >
                Concluir vistoria
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
