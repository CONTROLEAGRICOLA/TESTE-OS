// =============================================================
// sessao.js: quem entrou no app
// =============================================================
// Quem entra com a senha recebe um "passe" do servidor. O passe vai em todo pedido
// (o servidor.js cuida disso). Se o servidor disser que ele não vale mais, o app pede a senha de novo.
//
// Modo administrador (29/12, igual ao "Ver como líder" do app de hoje): quem entrou com PERFIL = ADMIN
// pode escolher um líder e usar o app como ele. Aí o sessaoAtual() devolve o crachá e o nome do líder
// (o app inteiro passa a usar o crachá dele) e o passe continua o do administrador, que vai em
// sessao.admin. O login não muda. A escolha fica em sessionStorage (admin_ver_como, a mesma chave do
// app de hoje): fechar o app acaba com ela. Só vale se o login guardado for de um ADMIN e for o
// mesmo administrador que escolheu.
import { CHAVES, lerTexto, gravarTexto, apagar } from './guardado.js';
import { nomeSemCracha } from './util.js';

const CHAVE_VER_COMO = 'admin_ver_como';

// O login guardado: { cracha, nome, nomeCurto, perfil, passe } (null = ninguém)
function loginGuardado() {
    const passe = lerTexto(CHAVES.passe);
    const cracha = lerTexto(CHAVES.cracha);
    if (!passe || !cracha) return null;   // sem passe (login da versão antiga) = entra de novo com a senha
    const nome = lerTexto(CHAVES.nome) || cracha;
    return { cracha, nome, nomeCurto: nomeSemCracha(nome, cracha), perfil: lerTexto(CHAVES.perfil) || 'LIDER', passe };
}

// O líder que o administrador escolheu: { cracha, nome } ou null
function liderEscolhido(adminCracha) {
    try {
        const s = JSON.parse(sessionStorage.getItem(CHAVE_VER_COMO) || 'null');
        if (!s || String(s.admin) !== String(adminCracha) || !String(s.cracha || '').trim()) return null;
        return { cracha: String(s.cracha).trim(), nome: String(s.nome || s.cracha) };
    } catch (erro) {
        return null;
    }
}

// Quem o app está usando: { cracha, nome, nomeCurto, perfil, passe, admin } (null = ninguém).
// admin: o administrador (o login de verdade) quando ele está vendo como um líder; senão não existe.
export function sessaoAtual() {
    const login = loginGuardado();
    if (!login) return null;
    const lider = login.perfil === 'ADMIN' ? liderEscolhido(login.cracha) : null;
    if (!lider) return login;
    return { cracha: lider.cracha, nome: lider.nome, nomeCurto: nomeSemCracha(lider.nome, lider.cracha), perfil: 'LIDER', passe: login.passe, admin: login };
}

// Quem entrou com a senha (o administrador, mesmo quando ele está vendo como um líder)
export function sessaoDoLogin() {
    return loginGuardado();
}

// O administrador escolheu um líder ({ cracha, nome }). Devolve false se quem entrou não é ADMIN.
export function verComoLider(lider) {
    const login = loginGuardado();
    if (!login || login.perfil !== 'ADMIN' || !lider || !String(lider.cracha || '').trim()) return false;
    try {
        sessionStorage.setItem(CHAVE_VER_COMO, JSON.stringify({ admin: login.cracha, cracha: String(lider.cracha).trim(), nome: lider.nome }));
        return true;
    } catch (erro) {
        return false;
    }
}

// Voltou ao próprio perfil (ou saiu do app)
export function voltarAoMeuPerfil() {
    try { sessionStorage.removeItem(CHAVE_VER_COMO); } catch (erro) { /* nada guardado */ }
}

// Ao abrir o app: entra sozinho se marcou "Manter conectado"
export function deveEntrarSozinho() {
    return !!sessaoAtual() && lerTexto(CHAVES.manter) === 'true';
}

// Entrou: guarda quem é. "manter" = entrar sozinho da próxima vez. Um login novo começa no próprio perfil.
export function guardarSessao({ passe, perfil, cracha, nome }, manter) {
    voltarAoMeuPerfil();
    gravarTexto(CHAVES.passe, passe);
    gravarTexto(CHAVES.perfil, perfil || 'LIDER');
    gravarTexto(CHAVES.cracha, cracha);
    gravarTexto(CHAVES.nome, nome || cracha);
    gravarTexto(CHAVES.manter, manter ? 'true' : 'false');
}

// Saiu (ou o passe venceu): tira só o login. A fila do que não foi enviado e as listas ficam.
export function apagarSessao() {
    voltarAoMeuPerfil();
    apagar(CHAVES.passe, CHAVES.perfil, CHAVES.cracha, CHAVES.nome, CHAVES.manter);
}

// Sem internet, dá para entrar de novo só com o mesmo crachá que já estava neste celular
export function podeEntrarSemInternet(cracha) {
    return !!lerTexto(CHAVES.passe) && lerTexto(CHAVES.cracha) === String(cracha).trim();
}