export function renderExcecoes(container, contexto = {}) {
  container.replaceChildren();
  const card = document.createElement("section");
  card.className = "card";

  const titulo = document.createElement("h2");
  titulo.className = "titulo-secao";
  titulo.textContent = "Exceções";

  const texto = document.createElement("p");
  texto.className = "texto-suave";
  texto.textContent = contexto.dataSelecionada
    ? `Cadastro e edição de exceções (incluindo a data ${contexto.dataSelecionada}) e troca de folga serão implementados na Etapa 4.`
    : "Cadastro de exceções, períodos e troca de folga serão implementados na Etapa 4.";

  card.append(titulo, texto);
  container.append(card);
}
