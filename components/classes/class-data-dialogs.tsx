"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";

import type { alocacao, cadastros } from "@aloca/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Resultado } from "@/lib/server/resultado";
import { chaveDoNome, docentesDoTexto } from "@/lib/turmas/nome";

import type { AcoesDaTurma } from "./acoes";
import { codigoDaTurma } from "./logic";

/** Uma sala ativa do cadastro, com o que os diálogos da turma precisam para escolhê-la. */
export type SalaParaEscolha = Pick<
  cadastros.SalaDaLista,
  "id" | "codigo" | "capacidade" | "tipo" | "nomeNoHorario"
>;

export const avisoSemEstimativa =
  "Sem estimativa de alunos, a turma entra nas pendências.";

function Aviso({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[10px] border border-warning-border bg-warning-bg px-3 py-2 text-[13px] text-warning">
      {children}
    </p>
  );
}

export const FALHA_AO_GRAVAR = "Falha ao gravar no banco.";

export function Recusa({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-[10px] border border-destructive-border bg-destructive-bg px-3 py-2 text-[13px] text-destructive"
    >
      {children}
    </p>
  );
}

/**
 * Roda uma ação da página: enquanto grava, os botões esperam; a recusa fica no diálogo.
 * Devolve o resultado para quem chamou decidir o que fazer com o sucesso.
 */
export function useGravacao() {
  const [gravando, setGravando] = useState(false);
  const [recusa, setRecusa] = useState<Extract<Resultado<unknown>, { ok: false }> | null>(null);
  // O diálogo pode fechar com a gravação no ar (Cancelar, ou outro diálogo abrindo). A resposta
  // que volta depois não é dele: sem isto, ela fecharia o diálogo que abriu em seguida.
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  async function gravar<T>(fazer: () => Promise<Resultado<T>>): Promise<Resultado<T>> {
    setGravando(true);
    setRecusa(null);
    try {
      const resultado = await fazer();
      // A gravação valeu (a página já atualizou); só que este diálogo saiu, e quem chamou não
      // deve fechar nem navegar por ele: para ele, é como se nada tivesse voltado.
      if (!montado.current) return { ok: false, motivo: "" };
      if (!resultado.ok) setRecusa(resultado);
      return resultado;
    } catch (erro) {
      // A ação não respondeu (servidor fora, sessão perdida): sem isto o diálogo ficava mudo.
      console.error(erro);
      const falha = { ok: false as const, motivo: FALHA_AO_GRAVAR };
      if (montado.current) setRecusa(falha);
      return falha;
    } finally {
      if (montado.current) setGravando(false);
    }
  }

  return { gravando, recusa, gravar, limpar: () => setRecusa(null) };
}

const positivo = (texto: string) => Number.isInteger(Number(texto)) && Number(texto) > 0;

/**
 * A estimativa de alunos da turma (RF031): o número direto, ou, na turma de ingresso, as
 * vagas ofertadas. O modo pela turma de origem (aprovados mais repetentes) não está aqui.
 */
export function EstimateDialog({
  turma,
  registrar,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  registrar: AcoesDaTurma["registrarEstimativa"];
  onFechar: () => void;
}) {
  const [modo, setModo] = useState<"direta" | "ingresso">(
    turma.deIngresso ? "ingresso" : "direta",
  );
  const [alunos, setAlunos] = useState(String(turma.estimativaAlunos ?? ""));
  const [vagas, setVagas] = useState(String(turma.vagasOfertadas ?? ""));
  const { gravando, recusa, gravar } = useGravacao();
  const valor = modo === "direta" ? alunos : vagas;
  const codigo = codigoDaTurma(turma.nome);

  async function salvar() {
    const resultado = await gravar(() =>
      registrar(
        modo === "direta"
          ? { modo, turmaId: turma.id, alunos: Number(alunos) }
          : { modo, turmaId: turma.id, vagas: Number(vagas) },
      ),
    );
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Estimativa de alunos da {codigo}</DialogTitle>
          <DialogDescription>
            Quantos alunos a turma deve ter no semestre. É o número que a sala de
            referência precisa sentar.
          </DialogDescription>
        </DialogHeader>

        {turma.deIngresso ? (
          <RadioGroup
            value={modo}
            onValueChange={(v) => setModo(v as "direta" | "ingresso")}
            className="gap-2"
          >
            <Label htmlFor="estimativa-modo-ingresso" className="flex items-center gap-2 font-normal">
              <RadioGroupItem id="estimativa-modo-ingresso" value="ingresso" />
              Pelas vagas ofertadas (turma de ingresso)
            </Label>
            <Label htmlFor="estimativa-modo-direta" className="flex items-center gap-2 font-normal">
              <RadioGroupItem id="estimativa-modo-direta" value="direta" />
              Número de alunos informado
            </Label>
          </RadioGroup>
        ) : null}

        {modo === "direta" ? (
          <div className="grid gap-1.5">
            <Label htmlFor="estimativa-alunos">Estimativa de alunos</Label>
            <Input
              id="estimativa-alunos"
              type="number"
              min={1}
              value={alunos}
              onChange={(e) => setAlunos(e.target.value)}
            />
          </div>
        ) : (
          <div className="grid gap-1.5">
            <Label htmlFor="estimativa-vagas">Vagas ofertadas</Label>
            <Input
              id="estimativa-vagas"
              type="number"
              min={1}
              value={vagas}
              onChange={(e) => setVagas(e.target.value)}
            />
          </div>
        )}

        <p className="text-xs text-muted-foreground">{avisoSemEstimativa}</p>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!positivo(valor) || gravando} onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A sala que a disciplina tem por ajuste, se tiver (a de alguma aula com origem de ajuste). */
function salaDoAjuste(disciplina: alocacao.DisciplinaDaTurma): { id: number; codigo: string } | null {
  const sala = disciplina.aulas.find((a) => a.sala?.origem === "ajuste_disciplina")?.sala;
  return sala ? { id: sala.id, codigo: sala.codigo } : null;
}

/** "1ª sugestão: livre em todas as faixas · do bloco do curso · cabe 35 em 40 cadeiras" (RF043, RN29, RN30). */
function porQueNaPosicao(candidata: alocacao.SalaCandidata, posicao: number | null) {
  if (posicao === null) return `Fora das sugestões: ${candidata.impedimentos.join("; ")}.`;
  const defeitos = candidata.defeitos.length ? [`${candidata.defeitos.join(", ")} com defeito`] : [];
  return `${posicao}ª sugestão: ${[...candidata.motivo, ...defeitos].join(" · ")}.`;
}

/**
 * A sala só desta disciplina (RF041), a partir de uma data (RF086): antes dela, as aulas ficam
 * onde estavam. As salas vêm na ordem das sugestões (RF043): livre em todas as aulas da
 * disciplina, do bloco do curso e com cadeiras para a quantidade dela (RN29); as que não podem
 * ser sugeridas vêm à parte, com o impedimento (RN30). Com a quantidade acima da capacidade, o
 * serviço recusa com a regra RN25: o diálogo mostra o motivo e pede a confirmação para reenviar.
 */
export function RoomAdjustDialog({
  turma,
  disciplina,
  salas,
  ajustar,
  previaDoAjuste,
  salasParaAjuste,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  disciplina: alocacao.DisciplinaDaTurma;
  /** As salas ativas do cadastro; aqui entram as convencionais, enquanto as sugestões não chegam. */
  salas: SalaParaEscolha[];
  ajustar: AcoesDaTurma["ajustarSalaDaDisciplina"];
  /** Sem data, diz a primeira em que o ajuste pode valer: o padrão e o mínimo do campo. */
  previaDoAjuste: AcoesDaTurma["previaDoAjuste"];
  /** As salas na ordem das sugestões, com o motivo da posição (RF043). */
  salasParaAjuste: AcoesDaTurma["salasParaAjuste"];
  /** Com a mensagem, se alguma aula ficou sem sala. */
  onFechar: (aviso?: string) => void;
}) {
  const atual = salaDoAjuste(disciplina);
  const [sala, setSala] = useState(atual === null ? "referencia" : String(atual.id));
  // Em branco, o serviço usa a primeira data possível; a prévia a traz para o campo.
  const [data, setData] = useState("");
  const [minimo, setMinimo] = useState<string | undefined>();
  const pedindoMinimo = useRef(false);
  // A sala para a qual a recusa veio: a resposta pode chegar depois de a pessoa trocar de sala, e a
  // confirmação (ou o aviso) de uma sala não vale para outra.
  const [salaDaRecusa, setSalaDaRecusa] = useState<string | null>(null);
  const { gravando, recusa: recusaDoServico, gravar, limpar } = useGravacao();
  const recusa = recusaDoServico && salaDaRecusa === sala ? recusaDoServico : null;
  const nome = disciplina.disciplina.nome;
  const referencia = turma.salaReferencia;

  // As sugestões contam as aulas a partir da data do ajuste: mudou a data, a ordem pode mudar. A
  // primeira data possível é a mesma conta que a data em branco.
  const aPartirDe = data && data !== minimo ? data : "";
  const [ordem, setOrdem] = useState<{ sugestoes: alocacao.Sugestoes | null; motivo?: string } | null>(null);
  useEffect(() => {
    let vale = true;
    salasParaAjuste({ disciplinaTurmaId: disciplina.id, ...(aPartirDe ? { aPartirDe } : {}) })
      .then((r) => vale && setOrdem(r.ok ? { sugestoes: r.dados } : { sugestoes: null, motivo: r.motivo }))
      .catch((erro: unknown) => console.error(erro));
    return () => {
      vale = false;
    };
  }, [salasParaAjuste, disciplina.id, aPartirDe]);
  // A sala de referência é a opção de voltar às salas da turma, não uma sala do ajuste.
  const semReferencia = (c: alocacao.SalaCandidata) => c.sala.id !== referencia?.id;
  const sugeridas = ordem?.sugestoes?.sugestoes.filter(semReferencia) ?? null;
  const foraDasSugestoes = ordem?.sugestoes?.foraDasSugestoes.filter(semReferencia) ?? [];
  const candidatas = sugeridas ? [...sugeridas, ...foraDasSugestoes] : null;

  // Sem as sugestões (ainda lendo, ou a leitura falhou), as convencionais do cadastro, como antes.
  const opcoes: Pick<SalaParaEscolha, "id" | "codigo" | "capacidade">[] = candidatas
    ? candidatas.map((c) => c.sala)
    : salas.filter((s) => s.tipo === "convencional" && s.id !== referencia?.id);
  const escolhida = sala === "referencia" ? null : opcoes.find((s) => String(s.id) === sala);
  const candidataEscolhida = candidatas?.find((c) => String(c.sala.id) === sala) ?? null;
  const posicaoEscolhida = candidataEscolhida && sugeridas ? sugeridas.indexOf(candidataEscolhida) + 1 || null : null;
  const rotulo = (s: Pick<SalaParaEscolha, "codigo" | "capacidade">) =>
    `${s.codigo} · ${s.capacidade === null ? "capacidade desconhecida" : `${s.capacidade} cadeiras`}`;
  // A sala do ajuste que saiu do cadastro ativo (desativada): sem opção no seletor, ele ficaria
  // vazio e só a recusa do serviço diria o motivo. Aparece como indisponível e exige trocar.
  const ajusteDesativado =
    atual !== null && sala === String(atual.id) && !opcoes.some((s) => s.id === atual.id) && atual.id !== referencia?.id;
  const quantidade = disciplina.quantidadeAlunos ?? turma.quantidadeConsiderada;
  const acima =
    escolhida?.capacidade != null && quantidade != null && quantidade > escolhida.capacidade;
  const pedeConfirmacao = recusa?.regra === "RN25";

  /**
   * A primeira data em que o ajuste pode valer não depende da sala, mas a prévia precisa de uma que
   * o serviço aceite: voltar à sala de referência sem ajuste ele recusa. Sem a prévia, o campo fica
   * em branco e o serviço usa a primeira data possível.
   */
  function conhecerMinimo(escolhida: string) {
    if (minimo !== undefined || pedindoMinimo.current) return;
    if (escolhida === "referencia" && atual === null) return;
    pedindoMinimo.current = true;
    previaDoAjuste({ disciplinaTurmaId: disciplina.id, salaId: escolhida === "referencia" ? null : Number(escolhida) })
      .then((r) => {
        if (!r.ok) return;
        setMinimo(r.dados.desde);
        setData((d) => d || r.dados.desde);
      })
      .catch((erro: unknown) => console.error(erro))
      .finally(() => {
        pedindoMinimo.current = false;
      });
  }

  useEffect(() => {
    conhecerMinimo(sala);
    // Ao abrir; as outras vêm da troca da sala.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function salvar(confirmarCapacidade: boolean) {
    const enviada = sala;
    const resultado = await gravar(() =>
      ajustar({
        disciplinaTurmaId: disciplina.id,
        salaId: enviada === "referencia" ? null : Number(enviada),
        ...(data ? { aPartirDe: data } : {}),
        confirmarCapacidade,
      }),
    );
    if (!resultado.ok) {
      setSalaDaRecusa(enviada);
      return;
    }
    const { semSala } = resultado.dados;
    onFechar(
      semSala.length
        ? `${semSala.length === 1 ? "Uma aula" : `${semSala.length} aulas`} de ${nome} ficou sem sala por conflito: ${semSala
            .map((a) => a.quando)
            .join("; ")}. Recebem sala em Encaixes.`
        : undefined,
    );
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Ajustar sala de {nome}</DialogTitle>
          <DialogDescription>
            {codigoDaTurma(turma.nome)} · o ajuste vale para todas as aulas da disciplina a partir
            da data e prevalece mesmo se a sala de referência mudar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-1.5">
          <Label>Sala</Label>
          <Select
            value={sala}
            onValueChange={(v) => {
              setSala(v);
              limpar();
              conhecerMinimo(v);
            }}
          >
            <SelectTrigger aria-label="Sala" className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-80">
              <SelectItem value="referencia">
                Sala de referência{referencia ? ` (${referencia.codigo})` : ""}
              </SelectItem>
              {sugeridas ? (
                <>
                  <SelectGroup>
                    <SelectLabel>Sugestões, na ordem</SelectLabel>
                    {sugeridas.map((c, i) => (
                      <SelectItem key={c.sala.id} value={String(c.sala.id)}>
                        {i + 1}. {rotulo(c.sala)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  {foraDasSugestoes.length ? (
                    <SelectGroup>
                      <SelectLabel>Fora das sugestões</SelectLabel>
                      {foraDasSugestoes.map((c) => (
                        <SelectItem key={c.sala.id} value={String(c.sala.id)}>
                          {rotulo(c.sala)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ) : null}
                </>
              ) : (
                opcoes.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {rotulo(s)}
                  </SelectItem>
                ))
              )}
              {ajusteDesativado && atual ? (
                <SelectItem value={String(atual.id)} disabled>
                  {atual.codigo} · desativada
                </SelectItem>
              ) : null}
            </SelectContent>
          </Select>
          {candidataEscolhida ? (
            <span className="text-xs text-foreground">{porQueNaPosicao(candidataEscolhida, posicaoEscolhida)}</span>
          ) : null}
          <span className="text-xs text-muted-foreground">
            {sugeridas
              ? `As salas vêm na ordem das sugestões: livre em todas as faixas, do bloco do curso, com cadeiras para ${
                  ordem?.sugestoes?.quantidadeConsiderada ?? "a quantidade de"
                } alunos. `
              : ordem?.motivo
                ? `Sem a ordem das sugestões: ${ordem.motivo} `
                : ""}
            A quantidade de alunos da disciplina muda em Alterar.
          </span>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="ajuste-a-partir-de">A partir de</Label>
          <Input
            id="ajuste-a-partir-de"
            type="date"
            value={data}
            min={minimo}
            onChange={(e) => {
              setData(e.target.value);
              limpar();
            }}
            className="w-[180px] bg-background"
          />
          <span className="text-xs text-muted-foreground">
            {data
              ? "Até a véspera, as aulas da disciplina ficam na sala de antes."
              : "Em branco, o ajuste vale a partir da primeira data possível."}
          </span>
        </div>

        {ajusteDesativado && atual ? (
          <Aviso>
            A sala {atual.codigo} está desativada. Escolha outra sala, ou a sala de referência, antes de
            salvar.
          </Aviso>
        ) : null}
        {acima && !pedeConfirmacao ? (
          <Aviso>
            {quantidade} alunos para {escolhida?.capacidade} cadeiras. Ao salvar, a
            disciplina passa a constar acima da capacidade.
          </Aviso>
        ) : null}
        {recusa ? (
          pedeConfirmacao ? <Aviso>{recusa.motivo}</Aviso> : <Recusa>{recusa.motivo}</Recusa>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onFechar()}>
            Cancelar
          </Button>
          {pedeConfirmacao ? (
            <Button type="button" disabled={gravando} onClick={() => salvar(true)}>
              Confirmar e salvar
            </Button>
          ) : (
            <Button type="button" disabled={gravando || ajusteDesativado} onClick={() => salvar(false)}>
              Salvar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** O nome, os docentes e a quantidade de alunos da disciplina, que valem para todas as aulas dela. */
export function SubjectDialog({
  turma,
  disciplina,
  alterar,
  excluir,
  onFechar,
}: {
  turma: alocacao.TurmaDetalhada;
  disciplina: alocacao.DisciplinaDaTurma;
  alterar: AcoesDaTurma["alterarDisciplina"];
  excluir: AcoesDaTurma["excluirDisciplina"];
  onFechar: () => void;
}) {
  const atual = disciplina.disciplina.nome;
  const [nome, setNome] = useState(atual);
  const [docentes, setDocentes] = useState(disciplina.docentes.join(" / "));
  const [alunos, setAlunos] = useState(
    disciplina.quantidadeAlunos != null ? String(disciplina.quantidadeAlunos) : "",
  );
  const { gravando, recusa, gravar } = useGravacao();
  // Excluir apaga do banco a disciplina, as aulas e as salas delas: o primeiro clique só avisa.
  const [confirmando, setConfirmando] = useState(false);
  const quantas = disciplina.aulas.length;

  const novo = nome.trim();
  const duplicada = turma.disciplinas.some(
    (d) => d.id !== disciplina.id && chaveDoNome(d.disciplina.nome) === chaveDoNome(novo),
  );
  const alunosInvalidos = alunos.trim() !== "" && !positivo(alunos);

  async function salvar() {
    const resultado = await gravar(() =>
      alterar({
        id: disciplina.id,
        nome: novo,
        docentes: docentesDoTexto(docentes),
        quantidadeAlunos: alunos.trim() === "" ? null : Number(alunos),
      }),
    );
    if (resultado.ok) onFechar();
  }

  async function tirar() {
    const resultado = await gravar(() => excluir(disciplina.id));
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{atual}</DialogTitle>
          <DialogDescription>
            {codigoDaTurma(turma.nome)} · o nome, os docentes e a quantidade valem para todas
            as aulas da disciplina na semana.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="disciplina-nome">Nome da disciplina</Label>
            <Input id="disciplina-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="disciplina-docente">Docentes</Label>
            <Input
              id="disciplina-docente"
              value={docentes}
              onChange={(e) => setDocentes(e.target.value)}
            />
            <span className="text-xs text-muted-foreground">Separe os nomes com /.</span>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="disciplina-alunos">
              Quantidade de alunos da disciplina{" "}
              <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Input
              id="disciplina-alunos"
              type="number"
              min={1}
              value={alunos}
              placeholder={turma.quantidadeConsiderada != null ? String(turma.quantidadeConsiderada) : ""}
              onChange={(e) => setAlunos(e.target.value)}
            />
            <span className="text-xs text-muted-foreground">
              Só quando difere da quantidade da turma.
            </span>
          </div>
        </div>

        {duplicada ? (
          <Recusa>
            A turma já tem a disciplina {novo}. Duas disciplinas não podem ocupar o mesmo
            nome.
          </Recusa>
        ) : null}
        {confirmando ? (
          <Aviso>
            Isso apaga a disciplina e {quantas === 1 ? "a aula" : `as ${quantas} aulas`} dela, com
            as salas, e não tem volta.
          </Aviso>
        ) : null}
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="me-auto text-destructive"
            disabled={gravando}
            onClick={confirmando ? tirar : () => setConfirmando(true)}
          >
            <Trash2 className="size-4" />
            {confirmando ? "Confirmar exclusão" : "Excluir disciplina"}
          </Button>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!novo || duplicada || alunosInvalidos || gravando}
            onClick={salvar}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
