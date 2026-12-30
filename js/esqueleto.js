// =============================================================
// esqueleto.js: blocos cinza no formato do que está chegando (23/12)
// =============================================================
// No lugar do "Buscando...": enquanto busca, a pessoa já vê onde as coisas vão aparecer.
// Um brilho passa pelos blocos; com menos movimento, eles ficam parados.
// O leitor de tela ouve o texto (ex.: "Buscando a programação...").
import { criar, por } from './util.js';

const MODELOS = {
    // Uma linha da programação da semana (Início)
    ordem: () => por(criar('div', 'esq-ordem'),
        criar('span', 'esq esq-quadrado'),
        por(criar('span', 'esq-linhas'), criar('span', 'esq esq-linha larga'), criar('span', 'esq esq-linha curta')),
        criar('span', 'esq esq-pilula')),
    // Um cartão (OS em Minhas OS e no Apontar, ordem na programação)
    cartao: () => por(criar('div', 'cartao esq-cartao'),
        criar('span', 'esq esq-linha titulo'),
        criar('span', 'esq esq-linha media'),
        criar('span', 'esq esq-barra'),
        por(criar('span', 'esq-rodape'), criar('span', 'esq esq-linha curta'), criar('span', 'esq esq-linha curta')))
};

// tipo: 'ordem' ou 'cartao'. quantos: quantos blocos. texto: o que o leitor de tela fala.
export function esqueleto(tipo, quantos = 3, texto = 'Carregando...') {
    const caixa = criar('div', `esqueleto esqueleto-${tipo}`);
    caixa.setAttribute('role', 'status');
    caixa.setAttribute('aria-busy', 'true');
    caixa.setAttribute('aria-label', texto);
    for (let i = 0; i < quantos; i++) {
        const bloco = MODELOS[tipo]();
        bloco.setAttribute('aria-hidden', 'true');
        caixa.append(bloco);
    }
    return caixa;
}

// Um número que ainda está chegando (o resumo da Início)
export function numeroChegando() {
    const bloco = criar('span', 'esq esq-numero');
    bloco.setAttribute('aria-label', 'buscando');
    return bloco;
}