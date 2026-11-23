# Como gerar o fixture

O extrator só é conferível contra o PDF real do horário oficial. Esse PDF tem nomes de
pessoas, então **não entra no git** — `.gitignore` ignora `lib/official-schedule/fixtures/*.pdf`.
Quem for rodar os testes do extrator gera o recorte uma vez na máquina.

## Recorte de 6 páginas

Escolhidas medindo as 185 páginas do documento, não de memória. Cada página existe no recorte
porque exercita uma regra que nenhum outro caso cobre.

| Página original | Título | O que exercita |
| --- | --- | --- |
| 8 | `CURSO DE EDIFICAÇÕES` | capa de curso, sem grade → página ignorada |
| 9 | `EDIFICAÇÕES - 211C` | **grade com dois turnos na mesma página** (manhã e tarde), curso e turma já cadastrados → caminho feliz ponta a ponta |
| 47 | `CURSO DE QUÍMICA` | capa com texto que não caiu em célula → pendência em página sem grade |
| 48 | `QUÍMICA - 711C` | grade cheia de curso cadastrado |
| 63 | `SUBSEQUENTE EM ELETROTÉNICA-431C` | turma só noturna (contador de turno avança pelos separadores) e **título com o "c" faltando**: `ELETROTÉNICA` ≠ `Eletrotécnica`, então vira problema de curso não cadastrado, nunca adivinhação |
| 156 | `QUÍMICA - 2º Período` | **grade publicada vazia**: título, dias e faixas presentes, nada dentro → turma sem aula |

```bash
PDF=$(ls ~/Downloads/*CURSOS*.pdf)
TMP=$(mktemp -d)
for p in 8 9 47 48 63 156; do
  pdfseparate -f $p -l $p "$PDF" $TMP/pg-$(printf %03d $p).pdf
done
pdfunite $TMP/pg-*.pdf lib/official-schedule/fixtures/schedule-excerpt.pdf
rm -rf $TMP
```

## Por que não Ghostscript

`gs -sPageList=2,3,43,55` reescreve os content streams, e o extrator passa a achar **zero
células** — verificado. O detector de célula lê `getOperatorList()` e depende dos caminhos
`moveTo`/`lineTo`/`closePath` + `fill` como o relatório aSc os emite; o Ghostscript os junta e
eles deixam de aparecer. `pdfseparate` e `pdfunite` (poppler) copiam os streams sem reescrever.

## Tamanho

O recorte sai com ~2,6 MB — **maior que o PDF inteiro (1,39 MB)**, porque cada página separada
carrega as fontes compartilhadas. É também a razão de não commitar nem o recorte nem o
documento integral.

## Rodando os testes sem o fixture

Os testes de `extrator` e `route` pulam com um aviso. `titulo`, `conversor`, `pdf-logica` e o
diálogo rodam sem PDF nenhum — é onde moram as regras de mapeamento.

Para apontar para outro arquivo: `HORARIO_PDF=/caminho/para/horario.pdf pnpm vitest run lib/official-schedule`.
