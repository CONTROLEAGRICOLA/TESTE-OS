// =============================================================
// telas/pre-ordem.js: o detalhe de uma ordem da programação (o "ver detalhes da pré ordem" de hoje)
// =============================================================
// Dados da ordem, talhões (o que falta abrir, o que já abriram, o que está em colheita),
// insumos com dose, total e faixa, equipamentos. Embaixo, "Abrir esta OS".
import { criar, por, ha, codigoENome, frase, substituirTela, telaDeOnde } from '../util.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { situacaoDoTalhao, statusDaOrdem, montarGrupos, chaveDaOrdem, seqNaFrase } from '../regras.js';
import { comecar, ordemQueEstaVendo, rascunhoAtual, tipoDaFazenda } from '../abertura.js';
import { topoDaTela, hectares } from './abrir-comum.js';

const NOME_DO_PROGRAMA = { AEREA: 'AÉREA', FERTIRRIGACAO: 'FERTIRRIGAÇÃO' };
const CLASSE_DO_STATUS = { 'Concluído': 'verde', 'Aberto': 'azul', 'Em colheita': 'ambar', 'A abrir': 'cinza' };
const virgula = n => String(n).replace('.', ',');

// "EM PROCESSO DE COLHEITA" → "em colheita · ordem de corte aberta" (outro status aparece como veio)
function textoDoStatus(status) {
    return /COLHEITA/i.test(status) ? 'em colheita · ordem de corte aberta' : String(status).toLowerCase();
}

export function mostrarPreOrdem(tela) {
    const ordem = ordemQueEstaVendo();
    if (!ordem) { substituirTela('#inicio'); return null; }   // abriu o app direto aqui: não tem ordem para mostrar
    const sessao = sessaoAtual();
    const { fazendas, operacoes, insumos, equipamentos } = dados.listas();
    const grupos = montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha));
    const status = statusDaOrdem(ordem, fazendas, grupos);

    const fazenda = fazendas.find(f => String(f.codigo).trim() === String(ordem.fa).trim());
    const reg = operacoes.find(r => String(r.operacao).startsWith(ordem.operacao + '-') && String(r.centroCusto).startsWith(ordem.centroCusto + '-'));
    const situacoes = (ordem.talhoes || []).map(t => ({ t, ...situacaoDoTalhao(ordem, t, fazendas) }));
    const livres = situacoes.filter(s => s.livre);
    const area = livres.reduce((soma, s) => soma + s.falta, 0);   // só o que falta abrir

    const topo = topoDaTela('Pré ordem', '#inicio', criar('span', `selo ${CLASSE_DO_STATUS[status] || 'cinza'}`, status));

    // Cabeçalho da ordem
    const programa = NOME_DO_PROGRAMA[ordem.programa];
    // "3ª da programação AÉREA" ou "Sequência 3,1 da programação AÉREA" (igual ao app de hoje)
    const seq = ordem.seq ? seqNaFrase(ordem.seq) : '';
    const deOnde = seq ? `${seq.charAt(0).toUpperCase() + seq.slice(1)} da programação${programa ? ' ' + programa : ''}` : (programa ? `Programação ${programa}` : 'Da programação');
    const tipo = fazenda ? (tipoDaFazenda(fazenda) === 'PRÓPRIA' ? 'Própria' : 'Fornecedores') : '';
    const cabecalho = por(criar('div', 'cartao detalhe-topo'),
        criar('span', 'detalhe-de-onde', deOnde),
        criar('strong', 'detalhe-fazenda', ordem.fazenda || `F.A ${ordem.fa}`),
        dado('F.A', `${ordem.fa}${tipo ? ' · ' + tipo : ''}`),
        dado('Operação', reg ? reg.operacao : `${ordem.operacao} - ${ordem.descricao || ''}`),
        dado('Centro de custo', reg ? codigoENome(reg.centroCusto) : String(ordem.centroCusto)),
        dado('Área a abrir', hectares(area)));

    // Talhões: o que falta abrir × o tamanho do talhão no cadastro (menor = parcial)
    const linhasTalhoes = situacoes.map(s => {
        if (s.fechado) return linhaComNota(s.t.talhao, 'verde', 'certo', `já aberto${s.quem ? ' por ' + s.quem : ''}`);
        if (s.colhendo) return linhaComNota(s.t.talhao, 'ambar', '', textoDoStatus(s.t.status));
        const situacao = !s.cad ? 'fora do cadastro' : (s.falta > 0 && s.falta < s.doTalhao - 0.001 ? 'parcial' : 'inteiro');
        const realizar = por(criar('span', 'num'), hectares(s.parcial ? s.falta : (Number(s.t.area) || s.falta)),
            s.parcial ? criar('small', '', `de ${hectares(Number(s.t.area) || s.doTalhao)}`) : null);
        const doTalhao = por(criar('span', 'num'), s.cad ? hectares(s.doTalhao) : '—', criar('small', '', situacao));
        const linha = por(criar('div', 'talhao-linha'), criar('b', 'talhao-num', String(s.t.talhao)), realizar, doTalhao);
        if (!s.parcial) return linha;
        return [linha, por(criar('p', 'talhao-obs'), icone('info', 'p'), `${ha(s.aberta)} ha já ${s.aberta === 1 ? 'aberto' : 'abertos'}${s.quem ? ' por ' + s.quem : ''}`)];
    });
    const talhoes = por(criar('section', 'bloco-detalhe'), criar('h2', 'rotulo', 'Talhões'),
        linhasTalhoes.length
            ? por(criar('div', 'cartao tabela-talhoes'),
                por(criar('div', 'talhao-linha cabeca'), criar('span', '', 'Talhão'), criar('span', 'num', 'A realizar'), criar('span', 'num', 'Do talhão')),
                ...linhasTalhoes)
            : criar('p', 'vazio-detalhe', 'Sem talhão na ordem'));

    // Insumos: dose, total previsto (dose × área a abrir) e a faixa do cadastro
    const itensInsumo = (ordem.insumos || []).map(x => {
        const ref = insumos.find(i => String(i.cod) === String(x.cod));
        const un = ref ? ref.un : String(x.unidade || '').replace(/\/ha$/i, '');
        const min = ref ? (parseFloat(ref.min) || 0) : 0;
        const max = ref ? (parseFloat(ref.max) || 0) : 0;
        const fora = max > 0 && x.dose > max ? 'acima do máximo' : (min > 0 && x.dose < min ? 'abaixo do mínimo' : '');
        const comAviso = !!fora || (!max && !!x.foraDaFaixa);
        const faixa = max > 0 ? `Faixa ${virgula(min)} a ${virgula(max)} ${un}/ha${fora ? ' · ' + fora : ''}` : (x.foraDaFaixa ? String(x.foraDaFaixa) : '');
        return por(criar('div', 'item-detalhe'),
            por(criar('span', 'item-nome'), ref ? ref.desc : x.insumo, ' ', criar('small', '', String(x.cod))),
            por(criar('span', 'item-numeros'),
                por(criar('span'), 'Dose ', criar('b', '', `${virgula(x.dose)} ${un}/ha`)),
                por(criar('span'), 'Total ', criar('b', '', `${ha(x.dose * area)} ${un}`))),
            faixa ? por(criar('span', comAviso ? 'item-faixa aviso' : 'item-faixa'), comAviso ? icone('alerta', 'p') : null, faixa) : null);
    });
    const blocoInsumos = por(criar('section', 'bloco-detalhe'), criar('h2', 'rotulo', 'Insumos'),
        itensInsumo.length ? por(criar('div', 'cartao lista-detalhe'), ...itensInsumo) : criar('p', 'vazio-detalhe', 'Sem recomendação de insumo'));

    // Equipamentos: como estão no cadastro do app (o que vai para a OS); fora do cadastro, o líder escolhe à mão
    const chips = (ordem.equipamentos || []).map(e => {
        const cad = equipamentoDoCadastro(e.nome, equipamentos);
        return cad
            ? por(criar('span', 'chip'), cad.nome, criar('small', '', frase(cad.propriedade || 'PRÓPRIO')))
            : por(criar('span', 'chip aviso'), icone('alerta', 'p'), e.nome, criar('small', '', 'fora do cadastro'));
    });
    const blocoEquipamentos = por(criar('section', 'bloco-detalhe'), criar('h2', 'rotulo', 'Equipamentos'),
        chips.length ? por(criar('div', 'chips'), ...chips) : criar('p', 'vazio-detalhe', 'Sem equipamento na programação'));

    // Rodapé: "Abrir esta OS" (ou voltar para a abertura que já está em andamento com esta ordem)
    const rascunho = rascunhoAtual();
    let rodape = null;
    if (rascunho && rascunho.ordem && chaveDaOrdem(rascunho.ordem) === chaveDaOrdem(ordem)) {
        const botao = criar('button', 'botao verde', 'Voltar para a abertura');
        botao.type = 'button';
        botao.addEventListener('click', () => {
            if (/^#abrir\/(onde|operacao|enviar)$/.test(telaDeOnde())) history.back();   // veio de um passo: volta para ele
            else location.hash = '#abrir/onde';
        });
        rodape = por(criar('footer', 'passo-rodape so-botao'), botao);
    } else if (livres.length) {
        const botao = criar('button', 'botao verde', 'Abrir esta OS');
        botao.type = 'button';
        botao.addEventListener('click', () => {
            comecar({ programacao: 'SIM', ordem });
            location.hash = '#abrir/onde';
        });
        rodape = por(criar('footer', 'passo-rodape so-botao'), botao);
    }

    tela.replaceChildren(por(criar('section', 'pagina passo'),
        topo,
        por(criar('div', 'corpo-passo'), cabecalho, talhoes, blocoInsumos, blocoEquipamentos),
        rodape));
    return null;
}

function dado(rotulo, valor) {
    return por(criar('div', 'dado'), criar('span', '', rotulo), criar('b', '', valor));
}

function linhaComNota(num, cor, nomeIcone, texto) {
    return por(criar('div', 'talhao-linha'), criar('b', 'talhao-num', String(num)),
        por(criar('span', `talhao-nota ${cor}`), nomeIcone ? icone(nomeIcone, 'p') : null, texto));
}

// O equipamento no cadastro do app: pelo nome igual; se não, pelo número da frota (se só um tiver esse número)
function equipamentoDoCadastro(nome, equipamentos) {
    const limpo = t => String(t || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const frotaDe = t => (String(t || '').match(/^\s*(\d+)/) || [])[1] || '';
    const exato = equipamentos.find(e => limpo(e.nome) === limpo(nome));
    if (exato) return exato;
    const frota = frotaDe(nome);
    const mesmos = frota ? equipamentos.filter(e => frotaDe(e.nome) === frota) : [];
    return mesmos.length === 1 ? mesmos[0] : null;
}