// =============================================================
// telas/conta.js: a janela da conta (no lugar do antigo Perfil): quem está logado e sair.
// O "Atualizar" das listas do app saiu daqui (23/12): agora é o botão do topo da Início.
// 29/12 (mockup aprovado pelo Kaique):
//   - para quem é ADMIN: o selo "Administrador" e o "Ver como líder" (telas/ver-como.js); vendo como
//     um líder, também o "Voltar ao meu perfil";
//   - "Instalar o app" (o "Criar atalho na tela inicial" do app de hoje), enquanto o app não estiver
//     instalado: no Android o próprio navegador pergunta; no iPhone, o passo a passo do Safari.
// =============================================================
import { criar, por, recado, VERSAO_DO_APP } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { sessaoAtual, sessaoDoLogin, apagarSessao } from '../sessao.js';
import { avisarSaida } from '../servidor.js';
import { listasBaixadasEm } from '../dados.js';
import { CHAVES, apagar, filaGuardada } from '../guardado.js';
import { jaInstalado, ehIPhone, podePedir, pedirInstalacao } from '../instalar.js';
import { abrirVerComo, voltarAoAdmin } from './ver-como.js';

// Uma linha de opção da conta: ícone, título, explicação e a seta
function opcaoDaConta(nomeDoIcone, titulo, texto, classe = '') {
    const botao = criar('button', `opcao conta-opcao${classe ? ' ' + classe : ''}`);
    botao.type = 'button';
    por(botao, por(criar('span', 'conta-opcao-icone'), icone(nomeDoIcone)),
        por(criar('span', 'opcao-textos'), criar('strong', '', titulo), criar('small', '', texto)), icone('seta'));
    return botao;
}

export function abrirConta({ aoSair }) {
    const sessao = sessaoAtual();
    const login = sessaoDoLogin();
    if (!sessao || !login) return;
    const ehAdmin = login.perfil === 'ADMIN';

    // Quem é (o login de verdade: o administrador continua sendo ele, mesmo vendo como um líder)
    const nome = criar('strong', '', login.nomeCurto);
    if (ehAdmin) nome.append(criar('span', 'selo-admin', 'Administrador'));
    const quem = por(criar('div', 'conta-quem'),
        por(criar('span', 'conta-avatar'), icone('pessoa')),
        por(criar('div'), nome, criar('span', '', `Crachá ${login.cracha}`)));

    // Ver como líder (só ADMIN) e instalar o app
    const opcoes = [];
    if (ehAdmin) {
        const verComo = opcaoDaConta('cracha', 'Ver como líder', sessao.admin
            ? `Agora: ${sessao.nomeCurto} (crachá ${sessao.cracha})`
            : 'Usar o app no lugar de um líder, para ajudar ou conferir', 'admin');
        verComo.addEventListener('click', () => { fechar(); abrirVerComo(); });
        opcoes.push(verComo);
        if (sessao.admin) {
            const voltar = opcaoDaConta('pessoa', 'Voltar ao meu perfil', `Sair do modo administrador e usar o app como ${login.nomeCurto}`, 'admin');
            voltar.addEventListener('click', () => { fechar(); voltarAoAdmin(); });
            opcoes.push(voltar);
        }
    }
    if (!jaInstalado()) {
        const instalar = opcaoDaConta('baixar', 'Instalar o app', 'Abre pela tela de início, como um aplicativo');
        instalar.addEventListener('click', () => { fechar(); instalarOApp(); });
        opcoes.push(instalar);
    }

    // Sair. Se tiver OS guardada esperando internet, avisa: ela continua no celular.
    const sair = criar('button', 'botao perigo');
    sair.type = 'button';
    por(sair, icone('sair'), 'Sair');
    const naFila = filaGuardada().filter(item => String(item.solicitante_cracha || sessao.cracha) === String(sessao.cracha)).length;
    const avisoFila = naFila ? criar('p', 'conta-aviso', `${naFila} ${naFila === 1 ? 'OS guardada' : 'OS guardadas'} neste celular ainda sem enviar. Ela continua aqui e vai quando você entrar de novo com internet.`) : null;

    // Embaixo, pequeno: a versão do app e de quando são as listas (fazendas, talhões...)
    const baixadas = listasBaixadasEm();
    const versao = criar('p', 'conta-versao', baixadas ? `${VERSAO_DO_APP} · listas de ${baixadas}` : VERSAO_DO_APP);
    const { fechar } = abrirJanela({
        titulo: 'Sua conta',
        conteudo: [quem, opcoes.length ? por(criar('div', 'conta-opcoes'), ...opcoes) : null, avisoFila, sair, versao]
    });

    sair.addEventListener('click', () => {
        avisarSaida();   // o passe deixa de valer no servidor
        // Sai o login e o que é só deste líder; a fila e as listas do app ficam (e o modo administrador acaba)
        apagar(CHAVES.minhasOS, CHAVES.minhasOSDono, CHAVES.programacao(sessao.cracha));
        apagarSessao();
        fechar();
        aoSair();
    });
}

// "Instalar o app" (na conta e no cartão da Início): o navegador pergunta; sem o aviso dele, o passo a passo
export async function instalarOApp() {
    if (!podePedir()) { abrirComoInstalar(); return; }
    const resposta = await pedirInstalacao();
    if (resposta === 'aceitou') recado('Pronto: o app foi instalado na tela de início.');
    else if (resposta === null) abrirComoInstalar();
}

// Sem o aviso do navegador (iPhone, ou um navegador que não pergunta): o passo a passo
function abrirComoInstalar() {
    const passo = (numero, texto) => por(criar('li'), criar('b', 'num', String(numero)), criar('span', '', texto));
    const conteudo = ehIPhone()
        ? [criar('p', 'janela-texto', 'No iPhone, o app se instala pelo Safari:'),
            por(criar('ol', 'passos-instalar'),
                passo(1, 'Toque em Compartilhar (o quadrado com a seta para cima), na barra do Safari.'),
                passo(2, 'Role e toque em "Adicionar à Tela de Início".'),
                passo(3, 'Toque em "Adicionar". O ícone do app aparece na tela de início.'))]
        : [criar('p', 'janela-texto', 'Pelo menu do navegador:'),
            por(criar('ol', 'passos-instalar'),
                passo(1, 'Toque nos três pontinhos (⋮), no canto de cima do navegador.'),
                passo(2, 'Toque em "Instalar app" ou "Adicionar à tela inicial".'),
                passo(3, 'Confirme. O ícone do app aparece na tela de início.'))];
    const entendi = criar('button', 'botao verde', 'Entendi');
    entendi.type = 'button';
    const janela = abrirJanela({ titulo: 'Instalar o app', conteudo: [...conteudo, entendi] });
    entendi.addEventListener('click', () => janela.fechar());
}