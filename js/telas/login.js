// =============================================================
// telas/login.js: entrar com crachá e senha (e a troca de senha do primeiro acesso)
// =============================================================
import { criar, por, vibrar } from '../util.js';
import { icone } from '../icones.js';
import { entrar, trocarSenha } from '../servidor.js';
import { guardarSessao, podeEntrarSemInternet, sessaoAtual } from '../sessao.js';
import { CHAVES, gravarTexto, lerTexto } from '../guardado.js';

// Um campo com rótulo, ícone e caixa (o do protótipo)
function campo({ id, rotulo, nomeIcone, tipo = 'text', modo, autocomplete, placeholder }) {
    const caixa = criar('div', 'caixa');
    const entrada = criar('input');
    entrada.id = id;
    entrada.type = tipo;
    entrada.required = true;
    if (modo) entrada.inputMode = modo;
    if (autocomplete) entrada.autocomplete = autocomplete;
    if (placeholder) entrada.placeholder = placeholder;
    por(caixa, icone(nomeIcone), entrada);

    // Senha: botão de mostrar e esconder
    if (tipo === 'password') {
        const olho = criar('button', 'botao-icone olho');
        olho.type = 'button';
        olho.setAttribute('aria-label', 'Mostrar senha');
        olho.setAttribute('aria-pressed', 'false');
        olho.append(icone('olho'));
        olho.addEventListener('click', () => {
            const mostrando = entrada.type === 'text';
            entrada.type = mostrando ? 'password' : 'text';
            olho.setAttribute('aria-pressed', String(!mostrando));
            olho.setAttribute('aria-label', mostrando ? 'Mostrar senha' : 'Esconder senha');
            olho.replaceChildren(icone(mostrando ? 'olho' : 'olhoFechado'));
        });
        caixa.append(olho);
    }
    // Tocar em qualquer lugar da caixa (no ícone também) abre o teclado do campo (29/12)
    caixa.addEventListener('click', evento => {
        if (evento.target instanceof Element && evento.target.closest('button')) return;
        entrada.focus();
    });

    const rotuloEl = criar('label', '', rotulo);
    rotuloEl.htmlFor = id;
    return { bloco: por(criar('div', 'campo'), rotuloEl, caixa), entrada };
}

// O topo com o logo (igual nas duas telas)
function marca(titulo, subtitulo) {
    const logo = criar('img');
    logo.src = 'logo.png';
    logo.alt = '';   // logo genérico, só enfeite: o título do lado já diz o que é
    return por(criar('div', 'marca'), logo, por(criar('div'), criar('h1', '', titulo), criar('p', 'sub', subtitulo)));
}

function mostrarErro(caixa, texto, tremer = true) {
    caixa.textContent = texto;
    caixa.hidden = !texto;
    if (texto && tremer) vibrar('erro');
}

function ocupado(botao, ocupadoAgora, textoNormal, textoOcupado) {
    botao.disabled = ocupadoAgora;
    botao.replaceChildren();
    if (ocupadoAgora) botao.append(icone('carregando'), textoOcupado);
    else botao.append(textoNormal);
    if (ocupadoAgora) botao.firstChild.classList.add('girando');
}

// ---------- Tela de entrar ----------
// aoEntrar(): chamado quando a pessoa entrou. recadoInicial: texto que já abre aparecendo (ex.: sessão venceu)
export function mostrarLogin(tela, { aoEntrar, recadoInicial = '' } = {}) {
    const formulario = criar('form', 'formulario');
    formulario.noValidate = true;
    const cracha = campo({ id: 'cracha', rotulo: 'Crachá', nomeIcone: 'cracha', modo: 'numeric', autocomplete: 'username', placeholder: 'Ex.: 49767' });
    const senha = campo({ id: 'senha', rotulo: 'Senha', nomeIcone: 'cadeado', tipo: 'password', autocomplete: 'current-password' });

    const manter = criar('input');
    manter.type = 'checkbox';
    manter.checked = lerTexto(CHAVES.manter) !== 'false';   // marcado, a não ser que da última vez tenham desmarcado
    const rotuloManter = por(criar('label', 'manter'), manter, 'Manter conectado neste celular');

    const erro = criar('p', 'erro');
    erro.setAttribute('role', 'alert');
    mostrarErro(erro, recadoInicial, false);   // o recado de quando a sessão venceu não vibra

    const botao = criar('button', 'botao verde', 'Entrar');
    botao.type = 'submit';

    // Já tinha alguém neste celular: o crachá vem preenchido
    const anterior = lerTexto(CHAVES.cracha);
    if (anterior) cracha.entrada.value = anterior;

    por(formulario, cracha.bloco, senha.bloco, rotuloManter, erro, botao);
    const pagina = por(criar('section', 'login'), marca('Controle Agrícola', 'Ordens de serviço no campo'), formulario);
    tela.replaceChildren(pagina);
    (anterior ? senha.entrada : cracha.entrada).focus();

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        const u = cracha.entrada.value.trim();
        const p = senha.entrada.value.trim();
        if (!u || !p) { mostrarErro(erro, 'Digite o crachá e a senha.'); return; }
        mostrarErro(erro, '');

        // Sem internet: só entra se for o mesmo crachá que já estava neste celular
        if (!navigator.onLine) {
            if (podeEntrarSemInternet(u)) { gravarTexto(CHAVES.manter, manter.checked ? 'true' : 'false'); aoEntrar(); }
            else mostrarErro(erro, 'Sem internet para entrar. Conecte e tente de novo.');
            return;
        }

        ocupado(botao, true, 'Entrar', 'Entrando...');
        try {
            const res = await entrar(u, p);
            if (!res.success) { mostrarErro(erro, res.error || 'Crachá ou senha não conferem.'); return; }
            const dados = { passe: res.passe, perfil: res.perfil || 'LIDER', cracha: String(res.cracha || u), nome: res.solicitante || u };
            if (res.primeiroAcesso) {
                gravarTexto(CHAVES.passe, res.passe);   // o passe já vale para trocar a senha
                mostrarTrocaDeSenha(tela, { ...dados, senhaAtual: p, manter: manter.checked, aoEntrar });
                return;
            }
            guardarSessao(dados, manter.checked);
            aoEntrar();
        } catch (falha) {
            // A internet caiu no meio: mesmo crachá deste celular entra com o que tem guardado
            if (podeEntrarSemInternet(u) && sessaoAtual()) { gravarTexto(CHAVES.manter, manter.checked ? 'true' : 'false'); aoEntrar(); }
            else mostrarErro(erro, 'Não consegui falar com o servidor. Confira a internet e tente de novo.');
        } finally {
            if (botao.isConnected) ocupado(botao, false, 'Entrar', 'Entrando...');
        }
    });
}

// ---------- Primeiro acesso: criar a senha ----------
function mostrarTrocaDeSenha(tela, pendente) {
    const formulario = criar('form', 'formulario');
    formulario.noValidate = true;
    const nova = campo({ id: 'nova-senha', rotulo: 'Nova senha', nomeIcone: 'cadeado', tipo: 'password', autocomplete: 'new-password' });
    const repetir = campo({ id: 'repetir-senha', rotulo: 'Repita a nova senha', nomeIcone: 'cadeado', tipo: 'password', autocomplete: 'new-password' });
    const erro = criar('p', 'erro');
    erro.setAttribute('role', 'alert');
    mostrarErro(erro, '');
    const botao = criar('button', 'botao verde', 'Salvar e entrar');
    botao.type = 'submit';
    const aviso = criar('p', 'aviso-senha', 'É o seu primeiro acesso. Crie uma senha só sua para continuar.');
    por(formulario, aviso, nova.bloco, repetir.bloco, erro, botao);
    tela.replaceChildren(por(criar('section', 'login'), marca('Crie sua senha', `Crachá ${pendente.cracha}`), formulario));
    nova.entrada.focus();

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        const senha = nova.entrada.value.trim();
        if (!senha) { mostrarErro(erro, 'Digite a nova senha.'); return; }
        if (senha !== repetir.entrada.value.trim()) { mostrarErro(erro, 'As duas senhas não estão iguais.'); return; }
        if (!navigator.onLine) { mostrarErro(erro, 'Conecte-se à internet para trocar a senha.'); return; }
        mostrarErro(erro, '');
        ocupado(botao, true, 'Salvar e entrar', 'Salvando...');
        try {
            const res = await trocarSenha(pendente.cracha, pendente.senhaAtual, senha, pendente.passe);
            if (!res.success) { mostrarErro(erro, res.error || 'Não consegui trocar a senha.'); return; }
            guardarSessao(pendente, pendente.manter);
            pendente.aoEntrar();
        } catch (falha) {
            mostrarErro(erro, 'Não consegui falar com o servidor. Tente de novo.');
        } finally {
            if (botao.isConnected) ocupado(botao, false, 'Salvar e entrar', 'Salvando...');
        }
    });
}