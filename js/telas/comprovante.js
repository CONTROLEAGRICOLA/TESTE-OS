// =============================================================
// telas/comprovante.js: o comprovante da OS (e o texto do WhatsApp)
// =============================================================
// O texto é o mesmo do app de hoje (montarTextoWhatsApp): quem recebe no WhatsApp vê igual.
// Na tela, o *negrito* e o _itálico_ do WhatsApp viram negrito e itálico de verdade (sem innerHTML).
import { criar, por, vibrar } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { sessaoAtual } from '../sessao.js';

const TITULOS = {
    '⚠️ OS NÃO SINCRONIZADA': '*SALVA NO CELULAR*\n_Vai ser enviada quando tiver internet_',
    'Em análise': '*ENVIADA PARA ANÁLISE*',
    'OS Lançada': '*OS LANÇADA*',
    'Rejeitado': '*REJEITADA PELO CONTROLE*'
};
const TIPOS = { LANCAMENTO: 'Abertura de OS', APONTAMENTO: 'Apontamento', ENCERRAMENTO: 'Encerramento da OS' };

// Número: "20.24" → "20,24" ('-' quando não é número)
export function numeroBR(valor, casas) {
    const n = parseFloat(String(valor).replace(',', '.'));
    return isNaN(n) ? '-' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

// "1:20.24ha, 6666 (Rateio):1.04ha" → "1 (20,24 ha), carreador 6666 (1,04 ha)"
export function talhoesLegiveis(texto) {
    return String(texto || '').split(',').map(t => t.trim()).filter(Boolean).map(t => {
        const [num, area] = t.split(':');
        const nome = num.includes('6666') ? 'carreador 6666' : num.trim();
        return area ? `${nome} (${numeroBR(area, 2)} ha)` : nome;
    }).join(', ');
}

// O texto do WhatsApp de uma OS (p = o pacote ou a linha que veio do servidor)
export function montarTextoWhatsApp(p, codTemp, nomeDoLider = '') {
    const numero = p.codigoOS ? `OS ${String(p.codigoOS).replace(/;/g, ' · ')}` : `aguardando nº da OS (${codTemp})`;
    const linhas = [
        TITULOS[p.status_aprovacao] || '*ORDEM DE SERVIÇO*',
        `_${TIPOS[p.tipo_registro] || p.tipo_registro} · ${numero}_`,
        '',
        p.fa_codigo || p.descricao_fazenda ? `*${p.fa_codigo} · ${p.descricao_fazenda}*` : '*Fazenda não informada*',
        `*Área:* ${p.tipo_registro === 'LANCAMENTO' && !talhoesLegiveis(p.talhoes) ? 'não informada' : numeroBR(p.area_total, 2) + ' ha'}`,
        `*Talhões:* ${talhoesLegiveis(p.talhoes) || (p.tipo_registro === 'LANCAMENTO' ? 'não informados' : '')}`,
        '',
        `*Operação:* ${p.operacao || 'não informada'}`
    ];
    const vazao = parseFloat(String(p.vazao ?? '').replace(',', '.'));
    if (vazao > 0) linhas.push(`*Vazão:* ${vazao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³/ha`);

    const insumos = (p.produtos || []).filter(prod => prod.cod && prod.cod !== '-');
    if (insumos.length) {
        linhas.push('*Insumos:*');
        insumos.forEach(prod => linhas.push(`• ${prod.cod} - ${prod.desc}`, `   Dose ${numeroBR(prod.dose, 3)} ${prod.un}/ha · Total ${numeroBR(prod.total, 2)} ${prod.un}`));
    }

    const quando = String(p.data_solicitacao || '').replace(',', '').slice(0, 16);   // "11/11/2026 08:42"
    linhas.push('', `*Solicitante:* ${nomeDoLider}${quando ? ' · ' + quando : ''}`);
    return linhas.join('\n');
}

// O texto do WhatsApp em elementos: *assim* vira negrito, _assim_ vira itálico (o resto é texto puro)
export function textoEmElementos(texto) {
    const caixa = document.createDocumentFragment();
    String(texto).split('\n').forEach((linha, i) => {
        if (i > 0) caixa.append(document.createElement('br'));
        for (const parte of linha.split(/(\*[^*]+\*)/)) {
            if (/^\*[^*]+\*$/.test(parte)) { caixa.append(criar('b', '', parte.slice(1, -1))); continue; }
            for (const pedaco of parte.split(/(_[^_]+_)/)) {
                if (/^_[^_]+_$/.test(pedaco)) caixa.append(criar('i', '', pedaco.slice(1, -1)));
                else if (pedaco) caixa.append(document.createTextNode(pedaco));
            }
        }
    });
    return caixa;
}

// O selo grande em cima do comprovante (23/12): o certo que se desenha (foi para o controle)
// ou o celular guardando (sem sinal: vai sozinha depois)
function seloDoEnvio(guardada) {
    const selo = criar('div', guardada ? 'selo-envio guardado' : 'selo-envio');
    selo.setAttribute('aria-hidden', 'true');
    if (guardada) {
        selo.append(icone('semInternet', 'g'));
        return selo;
    }
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'i g');
    const traco = document.createElementNS(NS, 'path');
    traco.setAttribute('d', 'm5.5 12.5 4.2 4.2L18.5 7.8');
    traco.setAttribute('pathLength', '1');   // o traço vai de 0 a 1: a animação desenha ele inteiro
    traco.setAttribute('class', 'traco-certo');
    svg.append(traco);
    selo.append(svg);
    return selo;
}

// A janela do comprovante, logo depois de enviar (ou de guardar no celular, sem sinal)
export function mostrarComprovante({ pacote, codigoTemp, guardada }) {
    const sessao = sessaoAtual();
    const texto = montarTextoWhatsApp(pacote, codigoTemp, sessao ? sessao.nomeCurto : '');

    // Apontamento (ou encerramento): a OS já tem número, então o texto é outro
    const apontou = pacote.tipo_registro === 'APONTAMENTO' || pacote.tipo_registro === 'ENCERRAMENTO';
    const corrigiu = pacote.action === 'editar_rejeitada';   // a correção de uma rejeitada (parte 4)
    const aviso = guardada
        ? por(criar('p', 'comprovante-aviso ambar'), corrigiu
            ? 'Não deu para enviar agora. A correção ficou guardada no celular e vai sozinha quando a internet voltar.'
            : apontou
                ? 'Não deu para enviar agora. O apontamento ficou guardado no celular e vai sozinho quando a internet voltar.'
                : 'Não deu para enviar agora. A OS ficou guardada no celular e vai sozinha quando a internet voltar.')
        : por(criar('p', 'comprovante-aviso'), corrigiu
            ? 'O controle já recebeu a correção e vai conferir de novo.'
            : apontou
                ? 'O controle já recebeu e vai conferir o apontamento.'
                : 'O controle já recebeu. O número da OS chega quando ela for lançada.');
    const cartao = por(criar('div', 'comprovante'), textoEmElementos(texto));

    const whatsapp = criar('a', 'botao verde');
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener';
    por(whatsapp, icone('mensagem'), 'Enviar no WhatsApp');
    const fechar = criar('button', 'botao claro', 'Fechar');
    fechar.type = 'button';

    const janela = abrirJanela({
        titulo: corrigiu ? (guardada ? 'Correção guardada no celular' : 'Correção enviada')
            : apontou ? (guardada ? 'Guardado no celular' : 'Enviado para análise') : (guardada ? 'Guardada no celular' : 'Enviada para análise'),
        conteudo: [seloDoEnvio(guardada), aviso, cartao, whatsapp, fechar]
    });
    fechar.addEventListener('click', () => janela.fechar());
    vibrar(guardada ? 'leve' : 'sucesso');
    return janela;
}