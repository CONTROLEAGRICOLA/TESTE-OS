// =============================================================
// telas/sino.js: a tela Avisos (o sino da Início, #avisos)
// =============================================================
// Em cima, o que precisa do líder: as rejeitadas (Corrigir ou Cancelar) e as canceladas pelo controle (Entendi).
// Depois, os avisos novos desde a última vez que ele abriu esta tela e, embaixo, os anteriores
// (OS lançada, apontamento lançado, OS encerrada e programação nova: js/avisos.js).
// Enquanto as notificações do celular não estiverem ligadas, o cartão para ativar fica no topo.
import { criar, por, recado, quandoFoi, lerData } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import * as avisos from '../avisos.js';
import * as notificacoes from '../notificacoes.js';
import { montarGrupos } from '../regras.js';
import { topoDaTela } from './abrir-comum.js';
import { cartaoParaResolver, linkDaOS } from './cartoes-os.js';
import { apontarNaOS } from './apontar.js';
import { jaInstalado, ehIPhone } from '../instalar.js';

// O ícone e a cor de cada tipo de aviso
const VISUAL = {
    'os-lancada': ['certo', 'verde'],
    'apontamento-lancado': ['certo', 'verde'],
    'os-encerrada': ['cadeado', 'cinza'],
    'programacao': ['calendario', 'verde']
};

export function mostrarAvisos(tela) {
    const sessao = sessaoAtual();
    if (!sessao) return null;
    const corpo = criar('div', 'corpo-passo corpo-avisos');
    tela.replaceChildren(por(criar('section', 'pagina passo'), topoDaTela('Avisos', '#inicio'), corpo));
    let ativando = false;
    desenhar();
    atualizar();

    const aoMudar = () => { if (corpo.isConnected) desenhar(); };
    window.addEventListener('os-atualizadas', aoMudar);
    window.addEventListener('avisos-mudaram', aoMudar);
    window.addEventListener('fila-mudou', aoMudar);
    return () => {
        window.removeEventListener('os-atualizadas', aoMudar);
        window.removeEventListener('avisos-mudaram', aoMudar);
        window.removeEventListener('fila-mudou', aoMudar);
        avisos.marcarVistos(sessao.cracha);   // saiu da tela: o que ele viu deixa de ser novo
    };

    // Busca as OS e a programação por trás, para os avisos ficarem em dia (a Início acabou de buscar? não busca)
    async function atualizar() {
        if (!navigator.onLine || dados.minhasOSBuscadasHaPouco(sessao.cracha)) return;
        await Promise.allSettled([dados.atualizarMinhasOS(sessao.cracha), dados.atualizarProgramacao(sessao.cracha)]);
        if (corpo.isConnected) desenhar();
    }

    function desenhar() {
        const g = montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha));
        const paraResolver = [...g.rejeitadas, ...g.canceladas].sort((a, b) => lerData(b.data) - lerData(a.data));
        const todos = avisos.lista(sessao.cracha);
        const novos = todos.filter(a => !a.visto);
        const anteriores = todos.filter(a => a.visto);
        const abertas = new Set(g.andamento.filter(os => !os.encerramentoPendente).map(os => os.abertura.codigoTemp));
        const existe = new Set(dados.minhasOS(sessao.cracha).map(r => r.codigoTemp));

        const partes = [cartaoDasNotificacoes()];
        if (paraResolver.length) partes.push(titulo(`Para resolver · ${paraResolver.length}`), ...paraResolver.map(cartaoParaResolver));
        if (novos.length) partes.push(titulo(`Novos · ${novos.length}`), ...novos.map(a => itemDoAviso(a, true, abertas, existe)));
        if (anteriores.length) partes.push(titulo('Anteriores'), ...anteriores.map(a => itemDoAviso(a, false, abertas, existe)));
        if (!paraResolver.length && !todos.length) {
            partes.push(por(criar('div', 'cartao em-breve'),
                por(criar('span', 'em-breve-icone'), icone('sino', 'g')),
                criar('strong', '', 'Nenhum aviso por enquanto'),
                criar('p', '', 'Aqui aparecem as OS lançadas, os apontamentos lançados, as OS encerradas, a programação nova e o que o controle rejeitar.')));
        }
        corpo.replaceChildren(...partes.filter(Boolean));
    }

    function titulo(texto) {
        return criar('h2', 'rotulo', texto);
    }

    // ---------- Um aviso ----------
    function itemDoAviso(aviso, novo, abertas, existe) {
        const [nomeIcone, cor] = VISUAL[aviso.tipo] || ['info', 'cinza'];
        const quando = por(criar('span', 'aviso-quando'), quandoFoi(aviso.quando, true));
        if (novo) {
            const ponto = criar('span', 'ponto-novo');
            ponto.setAttribute('aria-label', 'novo');
            quando.prepend(ponto);
        }
        return por(criar('article', novo ? 'aviso-item' : 'aviso-item antigo'),
            por(criar('span', `aviso-icone ${cor}`), icone(nomeIcone)),
            por(criar('span', 'aviso-corpo'),
                por(criar('span', 'aviso-cabeca'), criar('strong', '', aviso.titulo), quando),
                criar('span', 'aviso-texto', aviso.texto),
                acaoDoAviso(aviso, abertas, existe)));
    }

    // O que dá para fazer a partir do aviso: apontar na OS lançada (se ainda está aberta), ver a OS ou a programação
    function acaoDoAviso(aviso, abertas, existe) {
        if (aviso.tipo === 'programacao') return link('#programacao', 'Ver a programação');
        if (aviso.tipo === 'os-lancada' && abertas.has(aviso.os)) {
            const botao = criar('button', 'aviso-link');
            botao.type = 'button';
            por(botao, 'Apontar', icone('seta', 'p'));
            botao.addEventListener('click', () => apontarNaOS(aviso.os, botao));
            return botao;
        }
        return aviso.os && existe.has(aviso.os) ? link(linkDaOS(aviso.os), 'Ver a OS') : null;
    }

    function link(endereco, texto) {
        const a = criar('a', 'aviso-link');
        a.href = endereco;
        por(a, texto, icone('seta', 'p'));
        return a;
    }

    // ---------- Notificações do celular ----------
    function cartaoDasNotificacoes() {
        if (sessao.admin) return null;   // vendo como um líder: as notificações ficam no perfil do administrador
        const situacao = notificacoes.situacao(sessao.cracha);
        if (situacao === 'ativas') return null;
        const iPhone = ehIPhone();
        // Bloqueadas: no app instalado não tem a barra de endereço (29/12), então o caminho é outro
        const bloqueadas = !jaInstalado()
            ? 'As notificações estão bloqueadas neste navegador. Para liberar: toque no cadeado ao lado do endereço → Permissões → Notificações → Permitir.'
            : iPhone
                ? 'As notificações estão bloqueadas para o app. Para liberar: Ajustes do iPhone → Notificações → OS Clealco → Permitir Notificações.'
                : 'As notificações estão bloqueadas para o app. Para liberar: segure o ícone do app na tela de início → Informações do app → Notificações → Permitir.';
        const textos = {
            'sem-suporte': iPhone
                ? 'No iPhone: toque em Compartilhar → "Adicionar à Tela de Início", abra o app pelo ícone e volte aqui.'
                : 'Este navegador não recebe notificações. Use o Chrome.',
            'bloqueadas': bloqueadas,
            'desligadas': 'O celular avisa quando a OS for lançada, rejeitada ou encerrada, mesmo com o app fechado.'
        };
        let botao = null;
        if (situacao === 'desligadas') {
            botao = criar('button', 'botao verde pequeno', ativando ? 'Ativando...' : 'Ativar');
            botao.type = 'button';
            botao.disabled = ativando;
            botao.addEventListener('click', ativar);
        }
        return por(criar('section', 'cartao cartao-notificacoes'),
            por(criar('span', 'aviso-icone verde'), icone('sino')),
            por(criar('span', 'aviso-corpo'), criar('strong', '', 'Avisos no celular'), criar('span', 'aviso-texto', textos[situacao] || textos.desligadas)),
            botao);
    }

    async function ativar() {
        if (ativando) return;
        ativando = true;
        desenhar();
        const resultado = await notificacoes.ativar(sessao.cracha);
        ativando = false;
        if (corpo.isConnected) desenhar();
        if (resultado.ok) recado('Pronto! O celular vai avisar quando tiver novidade.');
        else if (resultado.motivo === 'sem-internet') recado('Precisa de internet para ativar.');
        else if (resultado.motivo === 'nao-deixou') recado('Para ativar, toque em "Permitir" quando o navegador perguntar.');
        else if (resultado.motivo === 'erro') {
            const ok = criar('button', 'botao verde', 'Entendi');
            ok.type = 'button';
            const janela = abrirJanela({ titulo: 'Não consegui ativar', conteudo: [criar('p', 'janela-texto', 'O navegador não deixou ligar as notificações agora:'), criar('p', 'erro', resultado.erro || 'Erro sem explicação.'), ok] });
            ok.addEventListener('click', () => janela.fechar());
        }
    }
}