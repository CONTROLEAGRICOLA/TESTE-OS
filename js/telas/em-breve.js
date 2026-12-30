// =============================================================
// telas/em-breve.js: o lugar das telas que ainda vão ser feitas (hoje, só a Calda pronta)
// =============================================================
import { criar, por } from '../util.js';
import { icone } from '../icones.js';

// 29/12: o texto não fala mais de "parte" (isso é da construção do app, não do líder)
export function mostrarEmBreve(tela, { titulo }) {
    const cabecalho = por(criar('header', 'topo-simples'), criar('h1', '', titulo));
    const aviso = por(criar('div', 'cartao em-breve'),
        por(criar('span', 'em-breve-icone'), icone('ferramenta', 'g')),
        criar('strong', '', 'Chega em breve'),
        criar('p', '', 'Esta parte do app ainda está sendo feita. Enquanto isso, continue fazendo como hoje.'));
    tela.replaceChildren(por(criar('section', 'pagina'), cabecalho, por(criar('div', 'corpo'), aviso)));
}