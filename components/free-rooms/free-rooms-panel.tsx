"use client";

import { useState, useTransition, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { disponibilidade, type cadastros } from "@aloca/contracts";

import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { Notice } from "@/components/shared/notice";
import { StatusChip } from "@/components/shared/status-chip";
import { FilterSelect } from "@/components/shared/filter-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "cn";

import { explicacoesSalas } from "../calendar/calendar-data";
import { diaLetivo, rotuloData, rotuloDataLonga } from "../calendar/calendar-logic";
import { TODAS } from "../shared/filter-neutral";
import {
  DIAS_DA_BUSCA,
  linkDeReserva,
  ROTULO_DO_TIPO_DE_SALA,
  urlDaBusca,
  type BuscaDeSalas,
  type ModoDaBusca,
} from "./free-filters";

const tamanhosPagina = [10, 25, 50];

const MODOS: readonly { modo: ModoDaBusca; rotulo: string }[] = [
  { modo: "data", rotulo: "Numa data" },
  { modo: "semana", rotulo: "Num dia da semana" },
];

const TIPOS_DE_SALA = Object.keys(ROTULO_DO_TIPO_DE_SALA) as cadastros.TipoDeSala[];

/**
 * A busca já resolvida pela página: o turno, a data, o dia da semana e o período existem, para os dois
 * modos de busca.
 */
export type BuscaResolvida = Omit<BuscaDeSalas, "data" | "turnoId" | "diaSemana" | "de" | "ate"> & {
  data: string;
  turnoId: number;
  diaSemana: number;
  de: string;
  ate: string;
};

/** O botão que liga e desliga: o modo da busca e as faixas de horário. */
const classeDoBotao = (marcado: boolean) =>
  cn(
    "rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors",
    marcado
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/70",
  );

export type OpcoesDaBusca = {
  blocos: { id: number; sigla: string; nome: string }[];
  itens: string[];
};

const motivos = disponibilidade.ROTULO_DO_MOTIVO_DA_FAIXA_LIVRE;

/**
 * A busca de salas livres numa data (RF071), ou num dia da semana em todas as datas de um período
 * (RF070), em faixas de horário, como o serviço a responde. A busca mora na URL: o botão Buscar a
 * reescreve e a página relê o serviço. O texto "livre por quê" é o do serviço, só na busca por data.
 */
export function FreeRoomsPanel(props: ComponentProps<typeof PainelDaBusca>) {
  // Outra busca na URL (voltar, avançar, link) remonta os controles com ela; a mesma busca com
  // resultado novo os deixa como estão, com o que o usuário ainda não buscou.
  return <PainelDaBusca key={urlDaBusca(props.busca)} {...props} />;
}

function PainelDaBusca({
  turnos,
  busca,
  resultado,
  erro,
  opcoes,
  aviso,
}: {
  /** Quando hoje cai fora do semestre de trabalho, a página abre noutro dia e diz por quê. */
  aviso?: string;
  turnos: cadastros.TurnoComFaixas[];
  busca: BuscaResolvida;
  /** As salas livres; nulo quando a busca não vale (fim de semana, sem faixa) ou foi recusada. */
  resultado: disponibilidade.SalasLivres | null;
  /** A recusa do serviço, por exemplo a data fora do semestre. */
  erro?: string;
  opcoes: OpcoesDaBusca;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [buscando, startTransition] = useTransition();

  const [modo, setModo] = useState<ModoDaBusca>(busca.modo ?? "data");
  const [data, setData] = useState(busca.data);
  const [diaSemana, setDiaSemana] = useState(busca.diaSemana);
  const [de, setDe] = useState(busca.de);
  const [ate, setAte] = useState(busca.ate);
  const [turnoId, setTurnoId] = useState(busca.turnoId);
  const [faixas, setFaixas] = useState<number[]>(busca.faixas);
  const [cadeiras, setCadeiras] = useState(busca.cadeiras === undefined ? "" : String(busca.cadeiras));
  const [tipo, setTipo] = useState<cadastros.TipoDeSala | undefined>(busca.tipo);
  const [itens, setItens] = useState<string[]>(busca.itens);
  const [blocoId, setBlocoId] = useState<number | undefined>(busca.blocoId);
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [todas, setTodas] = useState(false);

  const turno = turnos.find((t) => t.id === turnoId) ?? turnos[0];
  const naSemana = modo === "semana";
  const util = diaLetivo(data);
  const periodoValido = de <= ate;
  const podeBuscar = (naSemana ? periodoValido : util) && faixas.length > 0;
  const minimo = cadeiras && /^\d+$/.test(cadeiras) && Number(cadeiras) > 0 ? Number(cadeiras) : undefined;
  // O que a lista mostra é o resultado da busca da URL, e não o do formulário em edição.
  const turnoBuscado = turnos.find((t) => t.id === busca.turnoId) ?? turnos[0];
  const buscouNaSemana = busca.modo === "semana";

  function buscar() {
    const quando = naSemana ? { modo, diaSemana, de, ate } : { data };
    const url = urlDaBusca({ ...quando, turnoId: turno.id, faixas, cadeiras: minimo, tipo, blocoId, itens, enviada: true });
    startTransition(() => router.replace(url ? `${pathname}?${url}` : pathname, { scroll: false }));
  }

  const salas = resultado?.salas ?? [];
  const exibidas = todas ? salas : salas.slice(0, porPagina);
  const diaSemAula = buscouNaSemana ? undefined : resultado?.diasSemAula[0];
  const diasSemAulaNoPeriodo = buscouNaSemana ? (resultado?.diasSemAula ?? []) : [];
  // A reserva parte de uma data: na busca por dia da semana, a primeira do período.
  const dataDaReserva = buscouNaSemana ? (resultado?.datas[0] ?? busca.de) : busca.data;
  const colunas = buscouNaSemana ? 5 : 6;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-4">
        {aviso ? (
          <Notice tom="atencao" titulo="Fora do semestre de trabalho">
            {aviso}
          </Notice>
        ) : null}
        <SectionCard>
          <SectionTitle
            titulo="Procure a sala"
            descricao="Data ou dia da semana, faixas e o que a aula precisa encontrar na sala."
            info={{ assunto: "sala livre", texto: explicacoesSalas.salaLivre }}
          />
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4 border-b px-5 py-4">
            <div className="grid gap-1.5">
              <span id="livre-modo" className="text-[12.5px] text-muted-foreground">
                Quando
              </span>
              <div role="group" aria-labelledby="livre-modo" className="flex flex-wrap gap-1.5">
                {MODOS.map((m) => (
                  <button key={m.modo} type="button" aria-pressed={modo === m.modo} onClick={() => setModo(m.modo)} className={classeDoBotao(modo === m.modo)}>
                    {m.rotulo}
                  </button>
                ))}
              </div>
            </div>

            {naSemana ? (
              <>
                <FilterSelect
                  rotulo="Dia da semana"
                  legenda="Dia da semana"
                  valor={String(diaSemana)}
                  opcoes={DIAS_DA_BUSCA.map((d) => String(d.dia))}
                  rotuloDe={(v) => DIAS_DA_BUSCA.find((d) => String(d.dia) === v)?.nome ?? v}
                  onChange={(novo) => {
                    // A opção neutra do seletor não é um dia: a busca sempre tem um.
                    if (novo === TODAS) return;
                    setDiaSemana(Number(novo));
                  }}
                />
                <div className="grid gap-1.5">
                  <Label htmlFor="livre-de" className="text-[12.5px]">
                    De
                  </Label>
                  <Input id="livre-de" type="date" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} className="w-[168px]" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="livre-ate" className="text-[12.5px]">
                    Até
                  </Label>
                  <Input id="livre-ate" type="date" value={ate} onChange={(e) => e.target.value && setAte(e.target.value)} className="w-[168px]" />
                </div>
              </>
            ) : (
              <div className="grid gap-1.5">
                <Label htmlFor="livre-data" className="text-[12.5px]">
                  Data
                </Label>
                <Input
                  id="livre-data"
                  type="date"
                  value={data}
                  onChange={(e) => e.target.value && setData(e.target.value)}
                  className="w-[168px]"
                />
              </div>
            )}

            <FilterSelect
              rotulo="Turno"
              legenda="Turno"
              valor={String(turno.id)}
              opcoes={turnos.map((t) => String(t.id))}
              rotuloDe={(v) => turnos.find((t) => String(t.id) === v)?.nome ?? v}
              onChange={(novo) => {
                // A opção neutra do seletor não é um turno: a busca sempre tem um.
                if (novo === TODAS) return;
                setTurnoId(Number(novo));
                setFaixas([1]);
              }}
            />

            <div className="grid gap-1.5">
              <span className="text-[12.5px] text-muted-foreground">Faixas de horário</span>
              <div className="flex flex-wrap gap-1.5">
                {turno.faixas.map((f) => {
                  const marcada = faixas.includes(f.ordem);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={marcada}
                      onClick={() =>
                        setFaixas((atual) =>
                          atual.includes(f.ordem)
                            ? atual.filter((p) => p !== f.ordem)
                            : [...atual, f.ordem].sort((x, y) => x - y),
                        )
                      }
                      className={classeDoBotao(marcada)}
                    >
                      {f.ordem}ª · {f.inicio}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="livre-cadeiras" className="text-[12.5px]">
                Cadeiras (mínimo)
              </Label>
              <Input
                id="livre-cadeiras"
                type="number"
                min={1}
                value={cadeiras}
                onChange={(e) => setCadeiras(e.target.value)}
                className="w-[120px]"
              />
            </div>

            <FilterSelect
              rotulo="Tipo de sala"
              legenda="Todos os tipos"
              valor={tipo ?? TODAS}
              opcoes={TIPOS_DE_SALA}
              rotuloDe={(v) => ROTULO_DO_TIPO_DE_SALA[v as cadastros.TipoDeSala] ?? v}
              onChange={(v) => setTipo(v === TODAS ? undefined : (v as cadastros.TipoDeSala))}
            />

            {opcoes.itens.length ? (
              <div className="grid gap-1.5">
                <span className="text-[12.5px] text-muted-foreground">Itens em funcionamento</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {opcoes.itens.map((item) => (
                    <label key={item} className="flex items-center gap-1.5 text-[12.5px]">
                      <Checkbox
                        checked={itens.includes(item)}
                        onCheckedChange={(marcado) =>
                          setItens((atual) => (marcado === true ? [...atual, item] : atual.filter((i) => i !== item)))
                        }
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {opcoes.blocos.length ? (
              <FilterSelect
                rotulo="Bloco"
                legenda="Todos os blocos"
                valor={blocoId === undefined ? TODAS : String(blocoId)}
                opcoes={opcoes.blocos.map((b) => String(b.id))}
                rotuloDe={(v) => opcoes.blocos.find((b) => String(b.id) === v)?.nome ?? v}
                onChange={(v) => setBlocoId(v === TODAS ? undefined : Number(v))}
              />
            ) : null}

            <Button type="button" disabled={!podeBuscar || buscando} onClick={buscar}>
              Buscar salas
            </Button>
          </div>

          {!naSemana && !util ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="Fim de semana.">
                O campus não tem aulas regulares aos sábados e domingos. Escolha um dia útil.
              </Notice>
            </div>
          ) : null}

          {naSemana && !periodoValido ? (
            <div className="px-5 py-4">
              <Notice tom="atencao" titulo="O período termina antes de começar.">
                Escolha em Até uma data igual ou depois da de De.
              </Notice>
            </div>
          ) : null}

          {(naSemana ? periodoValido : util) && !faixas.length ? (
            <div className="px-5 py-4">
              <Notice tom="atencao" titulo="Escolha ao menos uma faixa de horário.">
                Sem faixa não há como dizer que a sala está livre.
              </Notice>
            </div>
          ) : null}

          {diaSemAula ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo={`${rotuloData(diaSemAula.data)} é dia sem aula.`}>
                {diaSemAula.motivo}. Todas as salas ativas ficam livres para reserva.
              </Notice>
            </div>
          ) : null}

          {diasSemAulaNoPeriodo.length ? (
            <div className="px-5 py-4">
              <Notice tom="info" titulo="O período tem dias sem aula.">
                {diasSemAulaNoPeriodo.map((d) => `${rotuloData(d.data)} (${d.motivo})`).join(", ")}. Neles, todas as salas ativas
                ficam livres.
              </Notice>
            </div>
          ) : null}

          {erro ? (
            <div className="px-5 py-4">
              <Notice tom="critico" titulo="A busca foi recusada.">
                {erro}
              </Notice>
            </div>
          ) : null}
        </SectionCard>

        {resultado ? (
          <SectionCard>
            <SectionTitle
              titulo={`${salas.length} ${salas.length === 1 ? "sala livre" : "salas livres"}`}
              descricao={`${buscouNaSemana ? rotuloDoPeriodo(busca.diaSemana, resultado.datas) : rotuloDataLonga(busca.data)} · ${rotuloDasFaixas(turnoBuscado, busca.faixas)}`}
            />
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sala</TableHead>
                    <TableHead>Bloco</TableHead>
                    <TableHead className="text-right">Cadeiras</TableHead>
                    {buscouNaSemana ? null : <TableHead>Por que está livre</TableHead>}
                    <TableHead>Itens com defeito</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exibidas.length ? (
                    exibidas.map(({ sala, motivos: porque }) => (
                      <TableRow key={sala.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <b className="font-mono">{sala.codigo}</b>
                            {sala.tipo === "laboratorio" ? <StatusChip tom="info">laboratório</StatusChip> : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {opcoes.blocos.find((b) => b.id === sala.bloco.id)?.nome ?? sala.bloco.sigla}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {sala.capacidade ?? "?"}
                          {/* A sala menor que o mínimo já saiu da lista; a de capacidade desconhecida fica, avisada (RN10). */}
                          {sala.capacidade === null && busca.cadeiras ? (
                            <StatusChip tom="atencao" className="ml-2">
                              capacidade não informada
                            </StatusChip>
                          ) : null}
                        </TableCell>
                        {buscouNaSemana ? null : <TableCell className="text-muted-foreground">{porque.map((m) => motivos[m]).join(", ")}</TableCell>}
                        <TableCell>
                          {sala.defeitos.length ? (
                            <span className="text-warning">{sala.defeitos.join(", ")}</span>
                          ) : (
                            <span className="text-muted-foreground">nenhum</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button asChild size="sm" variant="outline">
                            <Link href={linkDeReserva({ sala: sala.codigo, data: dataDaReserva, turno: turnoBuscado.nome, faixas: busca.faixas })}>
                              Reservar
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={colunas} className="py-10 text-center">
                        <div className="grid gap-1">
                          <b>Nenhuma sala livre</b>
                          <span className="text-sm text-muted-foreground">
                            Tente outras faixas de horário, outro bloco, outro tipo de sala ou menos cadeiras.
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {salas.length > tamanhosPagina[0] ? (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
                <FilterSelect
                  rotulo="Salas por página"
                  legenda="Salas por página"
                  valor={String(porPagina)}
                  opcoes={tamanhosPagina.map(String)}
                  onChange={(v) => {
                    setTodas(false);
                    setPorPagina(Number(v));
                  }}
                />
                {!todas && salas.length > porPagina ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setTodas(true)}>
                    Mostrar todas as {salas.length} salas
                  </Button>
                ) : null}
              </div>
            ) : null}
          </SectionCard>
        ) : null}
      </div>
    </TooltipProvider>
  );
}

/** "Segundas de 13/04/2026 a 06/07/2026 (13 datas)", das datas que o serviço conferiu. */
function rotuloDoPeriodo(diaSemana: number, datas: string[]): string {
  const dia = DIAS_DA_BUSCA.find((d) => d.dia === diaSemana)?.plural ?? "Datas";
  if (!datas.length) return dia;
  if (datas.length === 1) return `${dia}: só ${rotuloData(datas[0])}`;
  return `${dia} de ${rotuloData(datas[0])} a ${rotuloData(datas.at(-1)!)} (${datas.length} datas)`;
}

/** "1ª e 2ª aulas da manhã (07:00 às 08:40)", das faixas buscadas. */
function rotuloDasFaixas(turno: cadastros.TurnoComFaixas, ordens: number[]): string {
  const faixas = turno.faixas.filter((f) => ordens.includes(f.ordem));
  if (!faixas.length) return turno.nome;
  const nomes = faixas.map((f) => `${f.ordem}ª`);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0];
  return `${lista} ${faixas.length > 1 ? "aulas" : "aula"} da ${turno.nome.toLowerCase()} (${faixas[0].inicio} às ${faixas.at(-1)!.fim})`;
}
