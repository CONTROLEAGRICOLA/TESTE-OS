// =============================================================
// telas/detalhe-os.js: o detalhe de uma OS (#os/<código>)
// =============================================================
// OS lançada: em cima, quanto já foi apontado; depois os apontamentos (tocar abre o de cada um)
// e o que foi aberto. Embaixo: PDF (quando o controle já anexou), WhatsApp e Apontar (Kaique, 23/12).
// Solicitação (abertura esperando o número, apontamento, encerramento): o que foi enviado e o status.
// Rejeitada: o motivo, Corrigir e Cancelar. Cancelada pelo controle: o motivo e o Entendi.
import { criar, por, ha, voltar, quandoFoi, diaCurto, codigoENome, lerData } from '../util.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { LANCADA, REJEITADA, CANCELADA_CONTROLE, NAO_SINCRONIZADA, cancelada, osDaLista, numeroDe, talhoesEmTexto, lerTalhoes, dataDe } from '../regras.js';
import { lerISO } from '../abertura.js';
import { topoDaTela, hectares } from './abrir-comum.js';
import { numeroBR } from './comprovante.js';
import { apontarNaOS, barraDaOS } from './apontar.js';
import { etiquetaDe, seloDe, linkDaOS } from './cartoes-os.js';
import { corrigir, cancelar, entendi, baixarPDF, botaoWhatsApp } from './acoes-os.js';

const FOLGA = 0.001;

export function mostrarDetalhe(tela, codigoTemp) {
    const sessao = sessaoAtual();
    if (!sessao) return null;
    desenhar();

    // Chegou a lista nova (ou cancelou, Entendi, a fila foi): desenha de novo com o que mudou
    const aoMudar = () => { if (tela.querySelector('.detalhe-os')) desenhar(); };
    window.addEventListener('os-atualizadas', aoMudar);
    window.addEventListener('fila-mudou', aoMudar);
    return () => {
        window.removeEventListener('os-atualizadas', aoMudar);
        window.removeEventListener('fila-mudou', aoMudar);
    };

    function desenhar() {
        const lista = dados.minhasOS(sessao.cracha);
        const registro = lista.find(r => r.codigoTemp === codigoTemp);
        if (!registro) { telaSemOS(); return; }
        const mae = registro.tipo_registro === 'LANCAMENTO' ? null : lista.find(r => r.codigoTemp === registro.os_origem && r.tipo_registro === 'LANCAMENTO') || null;
        if (registro.tipo_registro === 'LANCAMENTO' && registro.status_aprovacao === LANCADA) telaDaOS(osDaLista(lista, codigoTemp));
        else telaDaSolicitacao(registro, mae);
    }

    // ---------- Não achou ----------
    function telaSemOS() {
        const botao = criar('button', 'botao verde', 'Ver Minhas OS');
        botao.type = 'button';
        botao.addEventListener('click', () => voltar('#minhas-os'));
        tela.replaceChildren(por(criar('section', 'pagina passo detalhe-os'), topoDaTela('OS', '#minhas-os'),
            por(criar('div', 'corpo-passo'), por(criar('div', 'cartao em-breve'),
                por(criar('span', 'em-breve-icone'), icone('alerta', 'g')),
                criar('strong', '', 'Esta OS não está neste celular'),
                criar('p', '', 'Ela pode ter sido cancelada, ou ainda não chegou. Toque em Atualizar, no topo da Início, e tente de novo.'),
                botao))));
    }

    // ---------- OS lançada ----------
    function telaDaOS(os) {
        const a = os.abertura;
        const numero = numeroDe(a) || 'OS';
        const ja = os.feito + os.aguardando;
        const pct = os.previsto > 0 ? Math.min(100, Math.round(ja / os.previsto * 100)) : 0;
        const selo = os.encerrada ? por(criar('span', 'selo cinza'), icone('cadeado', 'p'), 'Encerrada')
            : os.encerramentoPendente ? criar('span', 'selo ambar', 'Encerrando') : criar('span', 'selo azul', 'Aberta');
        const rejeitado = os.apontamentos.find(f => f.status_aprovacao === REJEITADA);
        const resumo = por(criar('section', 'cartao resumo-os'),
            por(criar('span', 'os-topo'), criar('strong', '', `${a.fa_codigo ? a.fa_codigo + ' · ' : ''}${a.descricao_fazenda || 'Sem fazenda'}`), selo),
            criar('span', 'os-op', [a.operacao, a.centro_custo ? codigoENome(a.centro_custo) : ''].filter(Boolean).join(' · ') || 'Sem operação'),
            barraDaOS(os.previsto, os.feito, os.aguardando),
            criar('span', 'os-numeros', `${ha(ja)} de ${ha(os.previsto)} ha já apontados · ${pct}%${os.aguardando > FOLGA ? ` · ${ha(os.aguardando)} em análise` : ''}`),
            rejeitado ? por(criar('p', 'aviso-minha perigo'), icone('alerta', 'p'), 'Tem apontamento rejeitado: toque nele, na lista, para corrigir') : null,
            os.encerramentoPendente ? por(criar('p', 'aviso-minha'), icone('cronometro', 'p'), 'Encerramento enviado, esperando análise') : null);

        const quantos = os.apontamentos.length;
        const apontamentos = por(criar('section', 'bloco-operacao'),
            por(criar('div', 'bloco-cabeca'), criar('h2', 'rotulo', 'Apontamentos'), criar('span', 'dica', String(quantos))),
            quantos ? por(criar('div', 'cartao lista-ap'), ...os.apontamentos.map(linhaDoApontamento))
                : criar('p', 'vazio-detalhe', 'Nenhum apontamento ainda.'));

        const aberto = por(criar('section', 'bloco-operacao'), criar('h2', 'rotulo', 'O que foi aberto'),
            por(criar('div', 'cartao bloco-detalhe'), ...paresDaAbertura(a)));

        // Embaixo: PDF (se já tem), WhatsApp e Apontar (se a OS está aberta).
        // Com o Apontar, o PDF e o WhatsApp ficam compactos (ícone em cima do nome) e o Apontar fica largo (29/12)
        const botoes = [];
        if (a.pdf_url) botoes.push(botaoPDF(a.codigoTemp));
        botoes.push(botaoWhatsApp(a));
        if (!os.encerrada && !os.encerramentoPendente) {
            for (const b of botoes) b.classList.add('compacto');
            const apontar = criar('button', 'botao verde');
            apontar.type = 'button';
            por(apontar, icone('cronometro'), 'Apontar');
            apontar.addEventListener('click', () => apontarNaOS(a.codigoTemp, apontar));
            botoes.push(apontar);
        }
        montar(numero, null, [resumo, apontamentos, aberto], botoes);
    }

    // Uma linha da lista de apontamentos: o dia, o que foi feito e o status. Tocar abre o apontamento.
    function linhaDoApontamento(f) {
        const linha = criar('a', 'linha-ap');
        linha.href = linkDaOS(f.codigoTemp);
        linha.dataset.os = f.codigoTemp;
        const talhoes = talhoesEmTexto(f.talhoes);
        const doControle = f.tipo_registro === 'ENCERRAMENTO' && !talhoes && !(parseFloat(f.area_total) > 0);
        const oque = doControle ? 'Encerrada pelo controle'
            : `${f.tipo_registro === 'ENCERRAMENTO' ? 'Encerramento · ' : ''}${talhoes || 'Sem talhão'} · ${hectares(f.area_total)}`;
        const dia = String(f.data_prevista_inicio || '').match(/^\d{4}-(\d{2})-(\d{2})$/);
        por(linha,
            criar('span', 'ap-data', dia ? `${dia[2]}/${dia[1]}` : quandoFoi(dataDe(f))),
            por(criar('span', 'ap-oque'), f.tipo_registro === 'ENCERRAMENTO' ? icone('cadeado', 'p') : null, oque),
            seloDe(f));
        linha.setAttribute('aria-label', `${oque}. ${seloDe(f).textContent}. Ver o apontamento`);
        return linha;
    }

    // ---------- Solicitação (abertura esperando o número, apontamento ou encerramento) ----------
    function telaDaSolicitacao(r, mae) {
        const abertura = r.tipo_registro === 'LANCAMENTO';
        const titulo = abertura ? 'Abertura de OS' : r.tipo_registro === 'ENCERRAMENTO' ? 'Encerramento' : 'Apontamento';
        const numero = numeroDe(r, mae);
        const naoEnviada = r.status_aprovacao === NAO_SINCRONIZADA;
        const quando = quandoFoi(dataDe(r), true);
        const verbo = naoEnviada ? 'Guardad' : 'Enviad';
        const partes = [];

        partes.push(por(criar('section', 'cartao resumo-os'),
            por(criar('span', 'os-topo'), criar('strong', '', `${r.fa_codigo ? r.fa_codigo + ' · ' : ''}${r.descricao_fazenda || 'Sem fazenda'}`), seloDe(r)),
            criar('span', 'os-op', [r.operacao, r.centro_custo ? codigoENome(r.centro_custo) : ''].filter(Boolean).join(' · ') || 'Sem operação'),
            criar('span', 'os-numeros', [etiquetaDe(r, mae), quando ? `${verbo}${abertura ? 'a' : 'o'} ${quando}` : ''].filter(Boolean).join(' · '))));

        if (r.status_aprovacao === REJEITADA || r.status_aprovacao === CANCELADA_CONTROLE) {
            const doControle = r.status_aprovacao === CANCELADA_CONTROLE;
            partes.push(por(criar('p', doControle ? 'motivo-controle cinza' : 'motivo-controle'),
                criar('b', '', doControle ? 'Motivo do cancelamento' : 'Motivo do controle'),
                criar('span', '', r.justificativa_controle || 'não informado')));
        }
        if (naoEnviada) {
            partes.push(por(criar('p', 'aviso-caixa cinza'), icone('semInternet', 'p'), r.action === 'editar_rejeitada'
                ? 'A correção está guardada no celular e vai sozinha quando a internet voltar.'
                : `${abertura ? 'Guardada' : 'Guardado'} no celular. ${abertura ? 'Vai sozinha' : 'Vai sozinho'} quando a internet voltar.`));
        }
        // O apontamento leva para a OS dele
        if (mae) {
            const link = criar('a', 'cartao link-os');
            link.href = linkDaOS(mae.codigoTemp);
            por(link, icone('prancheta'), por(criar('span', 'link-os-textos'), criar('strong', '', numeroDe(mae) || 'A OS'), criar('small', '', 'Ver a OS e os outros apontamentos')), icone('seta'));
            partes.push(link);
        }
        partes.push(por(criar('section', 'bloco-operacao'), criar('h2', 'rotulo', 'O que foi enviado'),
            por(criar('div', 'cartao bloco-detalhe'), ...(abertura ? paresDaAbertura(r) : paresDoApontamento(r)))));

        // Embaixo: Corrigir e Cancelar (rejeitada), Entendi (cancelada pelo controle) ou PDF e WhatsApp
        const botoes = [];
        if (r.status_aprovacao === REJEITADA) {
            const botaoCancelar = criar('button', 'botao claro', 'Cancelar');
            botaoCancelar.type = 'button';
            botaoCancelar.addEventListener('click', () => cancelar(r, { depois: () => voltar('#minhas-os') }));
            const botaoCorrigir = criar('button', 'botao verde');   // 29/12: a ação boa é verde (vermelho é problema ou perigo)
            botaoCorrigir.type = 'button';
            por(botaoCorrigir, icone('lapis'), 'Corrigir');
            botaoCorrigir.addEventListener('click', () => corrigir(r, botaoCorrigir));
            botoes.push(botaoCancelar, botaoCorrigir);
        } else if (r.status_aprovacao === CANCELADA_CONTROLE && !dados.canceladasVistas(sessao.cracha).includes(r.codigoTemp)) {
            const ok = criar('button', 'botao claro');
            ok.type = 'button';
            por(ok, icone('certo'), 'Entendi');
            ok.addEventListener('click', () => { entendi(r); voltar('#minhas-os'); });
            botoes.push(ok);
        } else if (!cancelada(r)) {
            if (r.pdf_url) botoes.push(botaoPDF(r.codigoTemp));
            botoes.push(botaoWhatsApp(r, mae));
        }
        montar(titulo, numero && !abertura ? numero : null, partes, botoes);
    }

    // ---------- Peças ----------

    // Topo, corpo e rodapé (o rodapé só com os botões que tiver)
    function montar(titulo, aDireita, partes, botoes) {
        const topo = topoDaTela(titulo, '#minhas-os', aDireita ? criar('span', 'passo-conta', aDireita) : null);
        const rodape = botoes.length ? por(criar('footer', `passo-rodape rodape-detalhe com-${botoes.length}`), ...botoes) : null;
        tela.replaceChildren(por(criar('section', 'pagina passo detalhe-os'), topo, por(criar('div', 'corpo-passo'), ...partes), rodape));
    }

    function botaoPDF(codigo) {
        const botao = criar('button', 'botao claro');
        botao.type = 'button';
        por(botao, icone('baixar'), 'PDF');
        botao.setAttribute('aria-label', 'Baixar o PDF da OS');
        botao.addEventListener('click', () => baixarPDF(codigo, botao));
        return botao;
    }

    function par(nome, valor) {
        if (valor === '' || valor === null || valor === undefined) return null;
        return por(criar('div', 'par'), criar('span', '', nome), criar('b', '', valor));
    }

    // "01/12 a 05/12" ou "qua 23/12"
    function datas(r) {
        const inicio = lerISO(r.data_prevista_inicio);
        const fim = lerISO(r.data_prevista_fim);
        if (!inicio) return '';
        const ddmm = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        return fim && fim.getTime() !== inicio.getTime() ? `${ddmm(inicio)} a ${ddmm(fim)}` : diaCurto(inicio);
    }

    // "4 (12,40 ha), 5 (8,15 ha) e carreador (1,03 ha)"
    function talhoesComArea(texto) {
        const itens = lerTalhoes(texto).map(t => `${t.num === '6666' ? 'carreador' : t.num} (${hectares(t.area)})`);
        return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : (itens[0] || '');
    }

    // "3410 TRATOR MF 7180 [C2], 2207 GRADE" → "3410 TRATOR MF 7180, 2207 GRADE"
    function equipamentos(texto) {
        return String(texto || '').split(',').map(e => e.replace(/\[[^\]]*\]/, '').trim()).filter(Boolean).join(', ');
    }

    function insumos(r, comDose) {
        const lista = (r.produtos || []).filter(p => p.cod && p.cod !== '-');
        if (!lista.length) return [par('Insumos', usaInsumo(r) ? 'nenhum' : 'não usa')];
        return lista.map((p, i) => par(i === 0 ? 'Insumos' : '',
            comDose ? `${p.desc} · ${numeroBR(p.dose, 3)} ${p.un}/ha · ${numeroBR(p.total, 2)} ${p.un}` : `${p.desc} · ${numeroBR(p.total, 2)} ${p.un}`));
    }

    // A operação usa insumo? Só não usa quando a ORIGEM dela é PRODUCAO (a mesma regra do Abrir OS)
    function usaInsumo(r) {
        const reg = dados.listas().operacoes.find(o => o.centroCusto === r.centro_custo && o.operacao === r.operacao);
        const origem = String((reg && reg.origem) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
        return origem !== 'PRODUCAO';
    }

    function paresDaAbertura(r) {
        const vazao = parseFloat(String(r.vazao ?? '').replace(',', '.'));
        return [
            par('Programação', r.programacao === 'NÃO' ? 'Fora da programação' : 'Da programação'),
            r.programacao === 'NÃO' ? par('Justificativa', r.carreador || 'sem justificativa') : null,
            par('Execução', datas(r)),
            par('Talhões', talhoesComArea(r.talhoes) || 'nenhum'),
            par('Área', hectares(r.area_total)),
            par('Equipamentos', equipamentos(r.equipamentos || r.frota) || 'nenhum'),
            ...insumos(r, true),
            vazao > 0 ? par('Vazão', `${vazao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³/ha`) : null,
            par('PEA', String(r.pea || '').trim()),
            par('Observação', String(r.observacao || '').trim()),
            par('Aberta em', quandoDoPedido(r))
        ];
    }

    function paresDoApontamento(r) {
        return [
            par('Execução', datas(r)),
            par('Talhões', talhoesComArea(r.talhoes) || 'nenhum'),
            par('Área', hectares(r.area_total)),
            par('Equipamentos', equipamentos(r.equipamentos || r.frota) || 'nenhum'),
            ...insumos(r, true),
            par('Encerra a OS', r.tipo_registro === 'ENCERRAMENTO' ? 'Sim' : 'Não'),
            par('PEA', String(r.pea || '').trim()),
            par('Observação', String(r.observacao || '').trim()),
            par('Feito em', quandoDoPedido(r))
        ];
    }

    // "01/12 às 08:10" (quando o líder fez; sem isso, quando chegou no servidor)
    function quandoDoPedido(r) {
        const ms = lerData(r.data_solicitacao) || lerData(r.dataSincronizacao);
        if (!ms) return '';
        const d = new Date(ms);
        const dois = n => String(n).padStart(2, '0');
        return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
    }
}