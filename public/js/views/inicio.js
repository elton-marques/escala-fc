export function renderInicio(container) {
  container.replaceChildren();
  const card = document.createElement("section");
  card.className = "card";

  const titulo = document.createElement("h2");
  titulo.className = "titulo-secao";
  titulo.textContent = "Início";

  const texto = document.createElement("p");
  texto.className = "texto-suave";
  texto.textContent =
    "O painel de Início (situação de hoje, próxima folga, próximos 7 dias e indicadores do mês) será implementado na Etapa 3.";

  card.append(titulo, texto);
  container.append(card);
}
