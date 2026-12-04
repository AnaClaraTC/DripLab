(() => {
    const el = (id) => document.getElementById(id);
    const moeda = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    /* ---------- FRETE (dados fictícios) ---------- */
    const inputCep = el('calc-frete-cep');
    const btnFrete = el('btn-calc-frete');
    const resultado = el('calc-frete-resultado');

    const opcoesFrete = [
        { nome: 'Econômico',        prazo: '7 a 10 dias úteis', valor: 19.90 },
        { nome: 'Expresso',         prazo: '2 a 4 dias úteis',  valor: 34.90 },
        { nome: 'Retirada na loja', prazo: 'Pronto em 1 dia útil', valor: 0 }
    ];

    // Máscara do CEP: 00000-000
    if (inputCep) {
        inputCep.addEventListener('input', () => {
            let v = inputCep.value.replace(/\D/g, '').slice(0, 8);
            if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5);
            inputCep.value = v;
        });

        inputCep.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                calcularFrete();
            }
        });
    }

    function calcularFrete() {
        const cep = inputCep.value.replace(/\D/g, '');

        resultado.hidden = false;

        if (cep.length !== 8) {
            resultado.innerHTML = '<p class="frete-erro">Informe um CEP válido com 8 números.</p>';
            return;
        }

        btnFrete.disabled = true;
        btnFrete.textContent = '...';

        // Pequena espera só para parecer um cálculo real
        setTimeout(() => {
            resultado.innerHTML = `
                <strong class="frete-destino">Destino: Rio de Janeiro / RJ</strong>
                ${opcoesFrete.map(o => `
                    <div class="frete-opcao">
                        <div class="frete-opcao-info">
                            <span class="frete-opcao-nome">${o.nome}</span>
                            <span class="frete-opcao-prazo">${o.prazo}</span>
                        </div>
                        <strong class="frete-valor ${o.valor === 0 ? 'frete-gratis' : ''}">
                            ${o.valor === 0 ? 'GRÁTIS' : moeda(o.valor)}
                        </strong>
                    </div>
                `).join('')}
            `;
            btnFrete.disabled = false;
            btnFrete.textContent = 'CALCULAR';
        }, 600);
    }

    if (btnFrete) btnFrete.addEventListener('click', calcularFrete);


    /* ---------- COMENTÁRIOS (só visual) ---------- */
    const lista = el('lista-comentarios');
    const form = el('form-novo-comentario');

    function criarComentario(nome, tipo, texto) {
        const art = document.createElement('article');
        art.className = 'comentario';

        const topo = document.createElement('div');
        topo.className = 'comentario-topo';

        const avatar = document.createElement('div');
        avatar.className = 'comentario-avatar';
        avatar.textContent = nome.charAt(0).toUpperCase();

        const autor = document.createElement('div');
        autor.className = 'comentario-autor';
        const strong = document.createElement('strong');
        strong.textContent = nome;
        const badge = document.createElement('span');
        badge.className = 'comentario-tipo';
        badge.textContent = tipo;
        autor.append(strong, badge);

        const data = document.createElement('span');
        data.className = 'comentario-data';
        data.textContent = new Date().toLocaleDateString('pt-BR');

        topo.append(avatar, autor, data);

        const p = document.createElement('p');
        p.className = 'comentario-texto';
        p.textContent = texto; // textContent evita injetar HTML

        art.append(topo, p);
        return art;
    }

    if (form && lista) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();

            const campo = el('texto-comentario');
            const texto = campo.value.trim();
            if (!texto) return;

            lista.prepend(criarComentario('Você', 'CLIENTE', texto));
            lista.prepend(criarComentario('Você', 'CLIENTE', texto));
            lista.scrollTo({ top: 0, behavior: 'smooth' });   // <- nova linha
            campo.value = '';
            campo.value = '';
        });
    }
})();