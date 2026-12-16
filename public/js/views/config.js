export function renderConfig(container, contexto = {}) {
  container.replaceChildren();

  const cardGrupo = document.createElement("section");
  cardGrupo.className = "card";

  const titulo = document.createElement("h2");
  titulo.className = "titulo-secao";
  titulo.textContent = "Configurações";

  const pGrupo = document.createElement("p");
  pGrupo.className = "texto-suave";
  pGrupo.textContent = contexto.grupo
    ? `Grupo selecionado: ${contexto.grupo.nome}. Backup, exclusão de dados e instalação do app serão concluídos nas Etapas 4 e 5.`
    : "Carregando configurações...";

  cardGrupo.append(titulo, pGrupo);

  const cardAviso = document.createElement("section");
  cardAviso.className = "card";

  const tituloAviso = document.createElement("h2");
  tituloAviso.className = "titulo-secao";
  tituloAviso.textContent = "Aviso importante";

  const pAviso = document.createElement("p");
  pAviso.className = "texto-suave";
  pAviso.textContent =
    "Ferramenta independente e não oficial. Escala prevista. Em caso de dúvida, vale a escala oficial da empresa.";

  cardAviso.append(tituloAviso, pAviso);
  container.append(cardGrupo, cardAviso);
}
