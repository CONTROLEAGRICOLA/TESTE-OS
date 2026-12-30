// =============================================================
// telas/ver-como.js: o modo administrador ("Ver como líder") — a lista dos líderes e a faixa vermelha
// =============================================================
// Igual ao do app de hoje (admin.js do repositório OS), no desenho do app novo (Kaique, 29/12):
//   - o "Ver como líder" fica na janela da conta (ícone de pessoa no topo da Início), só para ADMIN;
//   - escolhido o líder, uma faixa vermelha fica no topo de todas as telas: "Vendo como FULANO",
//     com "Trocar" (outro líder) e "Voltar" (ao próprio perfil). O app inteiro usa o crachá do líder:
//     dá para ver e também agir no nome dele, com o rastro do administrador (servidor.js);
//   - as notificações do celular não passam para o líder; fechar o app acaba com o modo (sessao.js).
// Quando o administrador troca de líder ou volta, avisa o app ("quem-mudou"), que recomeça pela Início.
import { criar, por, recado, nomeSemCracha } from '../util.js';
import { icone } from '../icones.js';
import { abrirEscolha } from '../janela.js';
import { sessaoAtual, sessaoDoLogin, verComoLider, voltarAoMeuPerfil } from '../sessao.js';
import * as servidor from '../servidor.js';

let lideres = null;   // a lista da aba LOGIN, buscada uma vez enquanto o app está aberto
let buscando = null;

function avisarQueMudou() {
    window.dispatchEvent(new CustomEvent('quem-mudou'));
}

// A lista para a escolha: { cracha, nome ("30307 - JOAO DA SILVA"), nomeCurto }, por nome, sem o próprio administrador
async function listaDosLideres() {
    if (lideres) return lideres;
    if (!buscando) {
        buscando = servidor.buscarLideres().then(dados => {
            const vistos = new Set();
            lideres = (dados || []).map(l => {
                const cracha = String(l.cracha || '').trim();
                const nomeCurto = nomeSemCracha(String(l.nome || '').trim(), cracha);
                return { cracha, nomeCurto, nome: `${cracha} - ${nomeCurto}` };
            }).filter(l => l.cracha && !vistos.has(l.cracha) && vistos.add(l.cracha))
                .sort((a, b) => a.nomeCurto.localeCompare(b.nomeCurto, 'pt-BR'));
            return lideres;
        }).finally(() => { buscando = null; });
    }
    return buscando;
}

// A janela "Ver como líder": a busca por nome ou crachá (o líder de agora fica marcado)
export async function abrirVerComo() {
    const login = sessaoDoLogin();
    if (!login || login.perfil !== 'ADMIN') return;
    if (!lideres && !navigator.onLine) { recado('Precisa de internet para buscar a lista dos líderes.'); return; }
    let lista;
    try {
        if (!lideres) recado('Buscando os líderes...', 20);
        lista = await listaDosLideres();
    } catch (erro) {
        recado(erro instanceof TypeError || (erro && (erro.name === 'TimeoutError' || erro.name === 'AbortError'))
            ? 'Não consegui falar com o servidor. Confira a internet e tente de novo.'
            : (erro && erro.message) || 'Não consegui buscar a lista dos líderes.');
        return;
    }
    const caixa = document.getElementById('recado');
    if (caixa) caixa.hidden = true;
    const agora = sessaoAtual();
    abrirEscolha({
        titulo: 'Ver como líder',
        dica: 'Nome ou crachá do líder',
        itens: lista.filter(l => l.cracha !== login.cracha),
        rotulo: l => l.nomeCurto,
        detalhe: l => `Crachá ${l.cracha}`,
        marcado: l => !!(agora && agora.admin && agora.cracha === l.cracha),
        focarBusca: true,
        vazio: 'Nenhum líder com esse nome ou crachá.',
        aoEscolher: l => {
            if (agora && agora.admin && agora.cracha === l.cracha) return;   // já é ele
            if (!verComoLider(l)) { recado('Só administrador pode ver como líder.'); return; }
            avisarQueMudou();   // a faixa aparece e o app recomeça pela Início do líder
        }
    });
}

export function voltarAoAdmin() {
    voltarAoMeuPerfil();
    avisarQueMudou();   // a faixa sai e o app recomeça pela Início do administrador
}

// ---------- A faixa vermelha ----------
let faixa = null;
let observador = null;

// Põe, troca ou tira a faixa conforme quem o app está usando. A altura dela vai para o CSS
// (--faixa-admin): a tela desce e os topos que ficam presos (telas cheias) param embaixo dela.
export function desenharFaixa(logado = true) {
    const sessao = logado ? sessaoAtual() : null;
    if (!sessao || !sessao.admin) {
        if (faixa) { faixa.remove(); faixa = null; }
        if (observador) { observador.disconnect(); observador = null; }
        document.body.classList.remove('vendo-como');
        document.documentElement.style.removeProperty('--faixa-admin');
        return;
    }
    if (!faixa) {
        faixa = criar('div', 'faixa-admin');
        faixa.setAttribute('role', 'region');
        faixa.setAttribute('aria-label', 'Modo administrador');
        document.body.prepend(faixa);
        if (typeof ResizeObserver === 'function') {
            observador = new ResizeObserver(() => medir());
            observador.observe(faixa);
        }
    }
    const trocar = criar('button', 'trocar', 'Trocar');
    trocar.type = 'button';
    trocar.setAttribute('aria-label', 'Trocar de líder');
    trocar.addEventListener('click', abrirVerComo);
    const voltar = criar('button', 'voltar', 'Voltar');
    voltar.type = 'button';
    voltar.setAttribute('aria-label', 'Voltar ao meu perfil');
    voltar.addEventListener('click', voltarAoAdmin);
    // Em cima, o nome inteiro (nome comprido quebra a linha, não é cortado); embaixo, o crachá e os botões
    faixa.replaceChildren(
        por(criar('div', 'faixa-nome'), icone('cracha'), criar('strong', '', `Vendo como ${sessao.nomeCurto}`)),
        por(criar('div', 'faixa-baixo'), criar('small', '', `Crachá ${sessao.cracha} · tudo fica no nome dele`), trocar, voltar));
    document.body.classList.add('vendo-como');
    medir();
}

function medir() {
    if (!faixa) return;
    document.documentElement.style.setProperty('--faixa-admin', `${Math.ceil(faixa.getBoundingClientRect().height)}px`);
}