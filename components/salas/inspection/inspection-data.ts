/**
 * O que cada número da vistoria quer dizer, escrito para quem está com a sala na
 * frente e o formulário no celular.
 */
export const explicacoesVistoria = {
  lista:
    "Sala vistoriada é sala com capacidade conhecida. Sem a medida, a alocação escolhe sala pelo que estava cadastrado antes, não pelo que a sala tem hoje.",
  capacidade:
    "Quantidade de cadeiras registrada na vistoria mais recente da sala. Sem cadeiras informadas, a sala aparece com capacidade desconhecida.",
  condicoes:
    "Unidades que podem ser usadas: total presente menos as com problema e as não verificadas. Nas cadeiras, vira a capacidade da sala. Um item com alguma unidade com problema aparece como defeito.",
  concluir:
    "A capacidade e os defeitos da sala só mudam quando a vistoria é concluída. Rascunho guarda a contagem e não muda a sala.",
}
