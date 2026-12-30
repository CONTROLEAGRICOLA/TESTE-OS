// =============================================================
// dica.js: a dica do dedo, uma vez só em cada celular (23/12)
// =============================================================
// "Passe o dedo para o lado para trocar de aba." Gesto não aparece na tela, então o app avisa uma vez.
// Só em celular (tela de toque, sem mouse). Aparece um instante depois de a aba abrir, em cima do menu.
// Some no "Entendi" ou quando a pessoa troca de aba passando o dedo (já aprendeu): não volta mais.
// Fica guardado em dica_deslizar (do celular, não do crachá: sair da conta não apaga).
// O toque passa através da dica (só o "Entendi" pega o toque), então ela não atrapalha o que está embaixo.
import { criar, por } from './util.js';
import { icone } from './icones.js';

const CHAVE = 'dica_deslizar';
let caixa = null;
let espera = null;

const ehCelular = () => !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);

function jaViu() {
    try { return localStorage.getItem(CHAVE) === 'vista'; } catch (erro) { return true; }
}

// Uma aba apareceu: daqui a pouco mostra a dica (se ainda não viu)
export function talvezMostrarDica() {
    clearTimeout(espera);
    if (jaViu() || !ehCelular()) return;
    espera = setTimeout(mostrar, caixa ? 0 : 1200);
}

function mostrar() {
    if (jaViu() || document.body.classList.contains('tela-cheia')) return;
    if (document.body.classList.contains('sem-rolagem')) { espera = setTimeout(mostrar, 1500); return; }   // janela aberta: espera fechar
    if (caixa) { caixa.hidden = false; return; }
    const entendi = criar('button', 'dica-ok', 'Entendi');
    entendi.type = 'button';
    entendi.addEventListener('click', dicaVista);
    caixa = por(criar('div', 'dica-deslizar'),
        por(criar('span', 'dica-gesto'), icone('deslizar')),
        criar('p', '', 'Passe o dedo para o lado para trocar de aba.'),
        entendi);
    caixa.setAttribute('role', 'status');
    document.body.append(caixa);
}

// Saiu das abas (tela cheia ou login): a dica sai junto e volta na próxima aba, se ainda não viu
export function esconderDica() {
    clearTimeout(espera);
    if (caixa) caixa.hidden = true;
}

// Viu (tocou em Entendi ou já trocou de aba com o dedo): não aparece mais neste celular
export function dicaVista() {
    clearTimeout(espera);
    try { localStorage.setItem(CHAVE, 'vista'); } catch (erro) { /* sem como guardar: aparece de novo */ }
    if (caixa) { caixa.remove(); caixa = null; }
}