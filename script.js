/* =========================================================
   Mr. Barber — comportamentos da página (versão Apple)
   ========================================================= */

// No iPhone, o :active do CSS só responde ao toque se existir um ouvinte de toque
document.addEventListener('touchstart', () => {}, { passive: true });

const NUMERO_WHATSAPP = '5562900000000'; // fictício (projeto conceito)

/* =========================================================
   1. Aberto agora? (horário de Anápolis, mesmo fuso de Brasília)
   Segunda a sábado, das 8h às 19h. Domingo fechado.
   ========================================================= */
const FUSO = 'America/Sao_Paulo';
const ABRE = 8 * 60;   // 8h em minutos
const FECHA = 19 * 60; // 19h em minutos
const DIAS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const agoraEmAnapolis = () => {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date());
  const pegar = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return { dia: DIAS_EN.indexOf(pegar('weekday')), minutos: Number(pegar('hour')) * 60 + Number(pegar('minute')) };
};

const atualizarStatus = () => {
  const { dia, minutos } = agoraEmAnapolis();
  const diaUtil = dia >= 1 && dia <= 6;
  const aberto = diaUtil && minutos >= ABRE && minutos < FECHA;

  // Duas versões do aviso: no celular estreito a longa partia o topo em duas linhas
  let longo = 'Aberto agora, até as 19h';
  let curto = 'Aberto até as 19h';
  if (!aberto) {
    let quando = 'segunda'; // sábado à noite e domingo
    if (diaUtil && minutos < ABRE) quando = 'hoje';
    else if (dia >= 1 && dia <= 5) quando = 'amanhã';
    curto = `Abre ${quando} às 8h`;
    longo = `Fechado agora. ${curto}`;
  }

  document.querySelectorAll('[data-status]').forEach((el) => {
    el.querySelector('.status__longo').textContent = longo;
    el.querySelector('.status__curto').textContent = curto;
    el.dataset.aberto = String(aberto);
    el.hidden = false;
  });

  // Marca o dia de hoje na tabela de horários
  document.querySelectorAll('.horarios tr').forEach((linha) => {
    const ehHoje = Number(linha.dataset.dia) === dia;
    linha.classList.toggle('hoje', ehHoje);
    const rotulo = linha.querySelector('.hoje__rotulo');
    if (ehHoje && !rotulo) linha.querySelector('th').insertAdjacentHTML('beforeend', '<span class="hoje__rotulo">hoje</span>');
    if (!ehHoje && rotulo) rotulo.remove();
  });
};

atualizarStatus();
setInterval(atualizarStatus, 60 * 1000); // confere de novo a cada minuto

// Data de hoje no topo da comanda, por extenso
const campoData = document.querySelector('[data-hoje]');
if (campoData) {
  campoData.textContent = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date());
}

/* =========================================================
   2. Monte seu atendimento: a comanda se preenche sozinha
   ========================================================= */
const DESCONTO_COMBO = 5; // corte + barba sai R$ 5 mais barato
const formulario = document.getElementById('monte');

if (formulario) {
  const caixas = [...formulario.querySelectorAll('input[name="servico"]')];
  const escolhaBarbeiro = formulario.querySelector('select[name="barbeiro"]');
  const escolhaDia = formulario.querySelector('select[name="dia"]');
  const listaComanda = document.getElementById('comanda-itens');
  const avisoVazia = document.getElementById('comanda-vazia');
  const campoTotal = document.getElementById('monte-total');
  const previa = document.getElementById('monte-previa');
  const botoesAgendar = document.querySelectorAll('[data-agendar]'); // todos os botões de agendar da página
  const rotulos = document.querySelectorAll('[data-rotulo]');        // os que dizem "Agende seu horário"
  let ultimoTotal = 0;
  let jaNaComanda = new Set(); // para animar só a linha que acabou de entrar

  // Preço na tela: \u00a0 é um espaço que não deixa "R$" e o número se separarem
  const reais = (valor) => `R$\u00a0${valor}`;

  // Campo "Dia": os próximos 6 dias em que a casa abre, começando por hoje
  const preencherDias = () => {
    const { dia: hoje, minutos } = agoraEmAnapolis();
    const formato = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, weekday: 'long', day: '2-digit', month: '2-digit' });
    const UM_DIA = 24 * 60 * 60 * 1000; // em milissegundos
    for (let i = 0; escolhaDia.options.length <= 6; i += 1) {
      const domingo = (hoje + i) % 7 === 0;
      const tarde = i === 0 && minutos > FECHA - 60; // falta menos de 1 hora para fechar
      if (domingo || tarde) continue;
      let [nome, data] = formato.format(new Date(Date.now() + i * UM_DIA)).split(', '); // "sexta-feira", "18/12"
      if (i === 0) nome = 'hoje';
      if (i === 1) nome = 'amanhã';
      nome = nome.replace('-feira', '');
      escolhaDia.add(new Option(`${nome[0].toUpperCase()}${nome.slice(1)}, ${data}`, `${nome}, ${data}`));
    }
    document.getElementById('campo-dia').hidden = false;
  };
  preencherDias();

  // Junta os nomes como se fala: "corte", "corte e barba", "corte, barba e toalha quente"
  const juntarNomes = (nomes) => {
    if (nomes.length <= 1) return nomes.join('');
    return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  };

  // Escreve a mensagem do WhatsApp com tudo o que foi escolhido
  const montarMensagem = (marcados, total, barbeiro) => {
    const partes = [];
    if (marcados.length > 0) {
      const nomes = marcados.map((caixa) => caixa.dataset.nome);
      partes.push(`Olá, gostaria de agendar na Mr. Barber: ${juntarNomes(nomes)}.`, `Total: R$ ${total}.`);
      if (barbeiro) partes.push(`Barbeiro: ${barbeiro}.`);
    } else {
      partes.push(`Olá, gostaria de agendar um horário ${barbeiro ? `com o ${barbeiro} ` : ''}na Mr. Barber.`);
    }
    if (escolhaDia.value) partes.push(`Dia: ${escolhaDia.value}.`);
    return partes.join(' ');
  };

  // Uma linha da comanda: nome ..... valor
  const linha = (nome, valor, classe = '') => {
    const li = document.createElement('li');
    if (classe) li.className = classe;
    li.innerHTML = '<span class="comanda__nome"></span><span class="comanda__pontos" aria-hidden="true"></span><span class="comanda__valor"></span>';
    li.querySelector('.comanda__nome').textContent = nome;
    li.querySelector('.comanda__valor').textContent = valor;
    return li;
  };

  const atualizar = () => {
    const marcados = caixas.filter((caixa) => caixa.checked);
    const valores = marcados.map((caixa) => caixa.value);
    const temCombo = valores.includes('corte') && valores.includes('barba');

    // Soma os preços (data-preco vem como texto, Number() vira número)
    let total = marcados.reduce((soma, caixa) => soma + Number(caixa.dataset.preco), 0);
    if (temCombo) total -= DESCONTO_COMBO;

    // Redesenha a comanda
    listaComanda.replaceChildren();
    const agora = new Set();
    marcados.forEach((caixa) => {
      const nova = !jaNaComanda.has(caixa.value);
      listaComanda.append(linha(caixa.dataset.nome, reais(caixa.dataset.preco), nova ? 'nova' : ''));
      agora.add(caixa.value);
    });
    if (temCombo) {
      const nova = !jaNaComanda.has('combo');
      listaComanda.append(linha('desconto do combo', `−\u00a0${reais(DESCONTO_COMBO)}`, `comanda__desconto${nova ? ' nova' : ''}`));
      agora.add('combo');
    }
    jaNaComanda = agora;
    avisoVazia.hidden = marcados.length > 0;

    // Total com um pequeno "toque" quando muda
    campoTotal.textContent = reais(total);
    if (total !== ultimoTotal) {
      campoTotal.classList.remove('mudou');
      void campoTotal.offsetWidth; // reinicia a animação
      campoTotal.classList.add('mudou');
      ultimoTotal = total;
    }

    // A prévia mostra a mensagem como ela vai chegar no WhatsApp
    previa.textContent = montarMensagem(marcados, total, escolhaBarbeiro.value).replaceAll('R$ ', 'R$\u00a0');

    // Todo botão de agendar da página leva a comanda junto.
    // data-agendar="Richard" fixa o barbeiro daquele botão; vazio, vale o escolhido na comanda.
    botoesAgendar.forEach((botao) => {
      const mensagem = montarMensagem(marcados, total, botao.dataset.agendar || escolhaBarbeiro.value);
      // encodeURIComponent troca espaços e acentos pelo formato que o link aceita
      botao.href = `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(mensagem)}`;
    });
    rotulos.forEach((rotulo) => {
      rotulo.textContent = marcados.length > 0 ? `Enviar comanda: ${reais(total)}` : 'Agende seu horário';
    });
  };

  formulario.addEventListener('change', atualizar);
  // Ao voltar do WhatsApp o navegador pode devolver os serviços marcados: a comanda se refaz
  window.addEventListener('pageshow', atualizar);
  // Enter dentro do formulário não recarrega a página
  formulario.addEventListener('submit', (evento) => evento.preventDefault());
  atualizar();
}

/* =========================================================
   3. Barra fixa do WhatsApp (celular)
   Aparece depois que o botão do hero sai da tela e some quando
   outro botão de agendar já está visível (nunca mostra dois juntos).
   ========================================================= */
const botaoHero = document.getElementById('hero-cta');
const outrosBotoes = [document.getElementById('servicos-cta'), document.getElementById('final-cta')].filter(Boolean);
const barra = document.querySelector('.barra-acao');
let fotoAberta = !document.documentElement.classList.contains('anima'); // sem animação, a foto já nasce aberta
let pintarBarra = () => {}; // definida logo abaixo, se a barra existir

if (botaoHero && barra) {
  let passouDoHero = false;
  const botoesVisiveis = new Set();
  const atualizarBarra = () => barra.classList.toggle('mostrar', passouDoHero && botoesVisiveis.size === 0);

  new IntersectionObserver(([entrada]) => {
    // Só conta como "passou" quando o botão saiu por cima (rolando para baixo)
    passouDoHero = !entrada.isIntersecting && entrada.boundingClientRect.top < 0;
    atualizarBarra();
  }).observe(botaoHero);

  const observarOutros = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (entrada.isIntersecting) botoesVisiveis.add(entrada.target);
      else botoesVisiveis.delete(entrada.target);
    });
    atualizarBarra();
  });
  outrosBotoes.forEach((botao) => observarOutros.observe(botao));

  // Seção preta ou foto escura atrás da barra? Olha só uma faixa fina na altura do botão
  const pretasAtras = new Set();
  // A foto do zoom só conta como escura depois que abre (antes disso há creme em volta dela)
  pintarBarra = () => {
    const temPreto = [...pretasAtras].some((el) => !el.matches('.zoom__quadro') || fotoAberta);
    barra.classList.toggle('sobre-preto', temPreto);
  };
  const observarPretas = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (entrada.isIntersecting) pretasAtras.add(entrada.target);
      else pretasAtras.delete(entrada.target);
    });
    pintarBarra();
  }, { rootMargin: '-94% 0px -5% 0px' });
  document.querySelectorAll('.servicos, .fechamento, .zoom__quadro').forEach((secao) => observarPretas.observe(secao));
}

/* =========================================================
   4. ANIMAÇÕES ESTILO APPLE
   A classe .anima já foi colocada no <html> pelo scriptzinho do
   <head> (só para quem não pediu menos movimento). Aqui avisamos
   que o script carregou e ligamos cada efeito.
   ========================================================= */
const raiz = document.documentElement;
const comAnimacao = raiz.classList.contains('anima');
if (comAnimacao) raiz.classList.add('anima-ok');

// Limita um número entre mínimo e máximo
const limitar = (valor, min = 0, max = 1) => Math.min(max, Math.max(min, valor));

/* ---------- Topo de vidro ----------
   Passou de 8px de rolagem, o topo vira vidro fosco (classe .rolou).
   Funciona para todo mundo: é só aparência, quase sem movimento. */
const cabecalho = document.querySelector('.topo');
let vidroLigado = null;
const conferirVidro = () => {
  const rolou = window.scrollY > 8;
  if (rolou === vidroLigado) return; // só mexe quando muda
  vidroLigado = rolou;
  cabecalho.classList.toggle('rolou', rolou);
};
window.addEventListener('scroll', conferirVidro, { passive: true });
conferirVidro();

/* ---------- Atalhos do topo ----------
   Sublinha um atalho por vez: o da seção que passa pela "linha de leitura",
   a 40% da altura da tela. No fim da página, em monitor alto, as últimas seções
   aparecem juntas e não chegam a essa linha: ali vale o atalho clicado, se o
   começo da seção dele está na tela, ou então o último (Endereço). */
const atalhos = [...document.querySelectorAll('.topo__nav a')];
const caixaDe = (atalho) => document.querySelector(atalho.hash).getBoundingClientRect();
let atalhoAtual;
const marcarAtalho = () => {
  if (!atalhos[0]?.offsetParent) return; // celular: os atalhos não aparecem
  const linha = window.innerHeight * 0.4;
  const noFim = window.innerHeight + window.scrollY >= raiz.scrollHeight - 2;
  const novo = noFim
    ? atalhos.find((atalho) => atalho.hash === window.location.hash && caixaDe(atalho).top >= 0) || atalhos[atalhos.length - 1]
    : atalhos.find((atalho) => caixaDe(atalho).top <= linha && caixaDe(atalho).bottom > linha);
  if (novo === atalhoAtual) return; // só mexe quando muda
  atalhoAtual?.removeAttribute('aria-current');
  novo?.setAttribute('aria-current', 'location'); // o CSS sublinha quem tem aria-current
  atalhoAtual = novo;
};
window.addEventListener('scroll', marcarAtalho, { passive: true });
window.addEventListener('resize', marcarAtalho);
window.addEventListener('hashchange', marcarAtalho); // clicou num atalho e a página não precisou rolar
marcarAtalho();

if (comAnimacao) {
  /* ---------- A. Abertura do nome ----------
     Espera a fonte Oswald carregar (no máximo 1,2 s) para o nome
     não trocar de letra no meio da animação. */
  const hero = document.querySelector('.hero');
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const fontes = document.fonts ? document.fonts.ready : Promise.resolve();
  Promise.race([fontes, esperar(1200)]).then(() => {
    // Dois quadros de espera: garante que o estado inicial já foi desenhado
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('entrou')));
  });

  /* ---------- C. Blocos que surgem ao entrar na tela ----------
     Cada bloco começa transparente e 32px abaixo; quando entra na
     tela, sobe e aparece. Irmãos entram em sequência (efeito cascata). */
  const blocos = document.querySelectorAll([
    '.ritual__texto > h2', '.ritual__intro', '.etapas li', '.ritual__nota', '.foto',
    '.numeros__titulo', '.numero',
    '.cabeca > *', '.cardapio__combo', '.grupo', '.cardapio__produto', '.comanda',
    '.equipe h2', '.forma', '.barbeiros li',
    '.sanfona', '.depoimentos__aviso', '.depoimento',
    '.fechamento__grade > div', '.horarios',
  ].join(','));

  const contagemPorPai = new Map();
  blocos.forEach((bloco) => {
    const ordem = contagemPorPai.get(bloco.parentElement) || 0;
    contagemPorPai.set(bloco.parentElement, ordem + 1);
    bloco.style.setProperty('--atraso', `${Math.min(ordem * 0.05, 0.2)}s`);
    bloco.classList.add('revelar');
  });

  const observarBlocos = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      entrada.target.classList.add('visivel');
      observarBlocos.unobserve(entrada.target); // anima uma vez só
    });
  }, { rootMargin: '0px 0px -10% 0px' });
  blocos.forEach((bloco) => observarBlocos.observe(bloco));

  /* ---------- B. Manifesto: palavra por palavra ----------
     Quebra a frase em <span class="palavra">. Enquanto a seção alta
     passa, o palco fica preso na tela e as palavras acendem na
     proporção exata da rolagem (rolou metade, acendeu metade). */
  const manifesto = document.querySelector('.manifesto');
  const frase = document.querySelector('[data-acender]');
  let palavras = [];
  if (manifesto && frase) {
    const texto = frase.textContent.trim();
    frase.textContent = '';
    texto.split(' ').forEach((pedaco, i) => {
      if (i > 0) frase.append(' ');
      const span = document.createElement('span');
      span.className = 'palavra';
      span.textContent = pedaco;
      frase.append(span);
    });
    palavras = [...frase.querySelectorAll('.palavra')];
  }
  let acesas = -1;

  const atualizarManifesto = () => {
    const caixa = manifesto.getBoundingClientRect();
    const palco = manifesto.querySelector('.manifesto__palco');
    const percurso = manifesto.offsetHeight - palco.offsetHeight; // quanto o palco fica preso
    const alturaTopo = document.querySelector('.topo').offsetHeight;
    if (percurso <= 0) { palavras.forEach((p) => p.classList.add('acesa')); return; }
    const progresso = limitar((alturaTopo - caixa.top) / percurso);
    // Começa a acender um pouco antes de prender e termina antes de soltar
    const quantas = Math.round(limitar((progresso + 0.06) / 0.8) * palavras.length);
    if (quantas === acesas) return; // nada mudou, não mexe no DOM
    acesas = quantas;
    palavras.forEach((palavra, i) => palavra.classList.toggle('acesa', i < quantas));
  };

  /* ---------- E. Seção preta abre para a tela cheia ----------
     --abre vai de 0 (cartão com cantos redondos e recuo nas laterais)
     até 1 (largura toda) enquanto a seção sobe da base até 1/4 da tela. */
  const servicos = document.querySelector('.servicos');
  let ultimoAbre = -1;
  const atualizarServicos = () => {
    const altura = window.innerHeight;
    const topo = servicos.getBoundingClientRect().top;
    const abre = Math.round(limitar((altura - topo) / (altura * 0.75)) * 1000) / 1000;
    if (abre === ultimoAbre) return;
    ultimoAbre = abre;
    servicos.style.setProperty('--abre', abre);
  };

  /* ---------- F. Zoom na foto ----------
     Enquanto a seção alta passa, a foto: 1) abre de cartão para tela
     cheia; 2) aproxima até a máquina na nuca; 3) mostra a frase final.
     O CSS lê os três números e faz o desenho. */
  const zoom = document.querySelector('.zoom');
  const suavizar = (t) => t * t * (3 - 2 * t); // começa e termina devagar
  const ultimoZoom = { cheio: -1, zoom: -1, legenda: -1 };
  const atualizarZoom = () => {
    const palco = zoom.querySelector('.zoom__palco');
    const percurso = zoom.offsetHeight - palco.offsetHeight;
    if (percurso <= 0) return;
    const alturaTopo = document.querySelector('.topo').offsetHeight;
    const p = limitar((alturaTopo - zoom.getBoundingClientRect().top) / percurso);
    const maximo = window.innerWidth >= 960 ? 2.4 : 2.2; // até onde a foto continua nítida
    const valores = {
      cheio: suavizar(limitar(p / 0.35)),
      zoom: 1 + (maximo - 1) * suavizar(limitar((p - 0.3) / 0.55)),
      legenda: limitar((p - 0.82) / 0.13),
    };
    if (fotoAberta !== valores.cheio > 0.5) {
      fotoAberta = !fotoAberta;
      pintarBarra(); // o botão do celular troca de cor junto com a foto
    }
    Object.entries(valores).forEach(([nome, valor]) => {
      const arredondado = Math.round(valor * 1000) / 1000;
      if (arredondado === ultimoZoom[nome]) return;
      ultimoZoom[nome] = arredondado;
      zoom.style.setProperty(`--${nome}`, arredondado);
    });
  };

  /* Um único "ouvinte" de rolagem para os efeitos acima.
     requestAnimationFrame junta várias rolagens num quadro só, e
     cada efeito só é calculado quando a seção está perto da tela. */
  const ativos = new Set();
  let quadroPedido = false;
  const quadro = () => {
    quadroPedido = false;
    if (ativos.has(manifesto)) atualizarManifesto();
    if (ativos.has(servicos)) atualizarServicos();
    if (ativos.has(zoom)) atualizarZoom();
  };
  const pedirQuadro = () => {
    if (quadroPedido) return;
    quadroPedido = true;
    requestAnimationFrame(quadro);
  };

  const observarPerto = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (entrada.isIntersecting) ativos.add(entrada.target);
      else ativos.delete(entrada.target);
    });
    pedirQuadro();
  }, { rootMargin: '25% 0px 25% 0px' });
  [manifesto, servicos, zoom].filter(Boolean).forEach((secao) => observarPerto.observe(secao));

  window.addEventListener('scroll', pedirQuadro, { passive: true });
  window.addEventListener('resize', () => {
    acesas = -1; ultimoAbre = -1; ultimoZoom.cheio = ultimoZoom.zoom = ultimoZoom.legenda = -1;
    pedirQuadro();
  });
  // Estado certo logo no início (se a página abrir no meio, por exemplo)
  if (manifesto) atualizarManifesto();
  if (servicos) atualizarServicos();
  if (zoom) atualizarZoom();

  /* ---------- D. Números que contam do zero ----------
     Quando a faixa aparece, cada número conta até o valor final,
     desacelerando no fim (como um contador mecânico parando). */
  const contadores = [...document.querySelectorAll('[data-contar]')];
  contadores.forEach((el) => { el.textContent = '0'; });

  const contar = (el, atraso) => {
    const final = Number(el.dataset.contar);
    const duracao = 1500;
    // Mede o número final e reserva essa largura, para o "h" não andar durante a contagem
    el.textContent = String(final);
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;
    el.textContent = '0';
    let inicio = null;
    const passo = (agora) => {
      if (inicio === null) inicio = agora + atraso;
      const t = limitar((agora - inicio) / duracao);
      const suave = 1 - (1 - t) ** 3; // desacelera no fim
      el.textContent = String(Math.round(suave * final));
      if (t < 1) requestAnimationFrame(passo);
      else el.style.minWidth = ''; // terminou: largura natural
    };
    requestAnimationFrame(passo);
  };

  const lista = document.querySelector('.numeros__lista');
  if (lista) {
    const observarNumeros = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      contadores.forEach((el, i) => contar(el, 250 + i * 120));
      observarNumeros.disconnect();
    }, { threshold: 0.35 });
    observarNumeros.observe(lista);
  }
}
