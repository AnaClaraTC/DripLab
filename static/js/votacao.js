(() => {
    const el = (id) => document.getElementById(id);
    const secao = el('secao-votacoes');
    const grade = el('grade-propostas-votacao');
    const regraEl = el('votacao-regra-texto');
    const feedbackEl = el('votacao-feedback');
    if (!secao || !grade) return;

    const getToken = () => localStorage.getItem('token') || localStorage.getItem('driplab_token');

    function atualizarPontosLocais(novosPontos) {
        if (typeof novosPontos !== 'number') return;
        ['usuario', 'driplab_usuario'].forEach((chave) => {
            try {
                const raw = localStorage.getItem(chave);
                if (!raw) return;
                const u = JSON.parse(raw);
                u.pontos = novosPontos;
                localStorage.setItem(chave, JSON.stringify(u));
            } catch (e) {}
        });
    }

    function mostrarFeedback(mensagem) {
        if (!feedbackEl) return;
        feedbackEl.textContent = mensagem;
        feedbackEl.hidden = false;
    }

    function montarTags(categoria) {
        return String(categoria || '')
            .split(',')
            .map(t => t.trim())
            .filter(Boolean)
            .map(t => `<span class="votacao-categoria">${t.toUpperCase()}</span>`)
            .join('');
    }

    async function carregarVotacao() {
        const token = getToken();
        const headers = token ? { 'Authorization': 'Bearer ' + token } : {};

        try {
            const resp = await fetch('/api/votacao/ativa', { headers });
            if (!resp.ok) {
                secao.hidden = true;
                secao.style.display = 'none';
                return;
            }

            const dados = await resp.json();
            const propostas = dados && Array.isArray(dados.propostas) ? dados.propostas : [];

            if (!dados || !dados.ativa || propostas.length < 2) {
                secao.hidden = true;
                secao.style.display = 'none';
                return;
            }

            secao.hidden = false;
            secao.style.display = 'block';

            const maxVotos = dados.sessao && Number(dados.sessao.max_votos) === 2 ? 2 : 1;
            if (regraEl) {
                regraEl.innerHTML = maxVotos === 2
                    ? 'Escolha até <strong>2 opções</strong> para o próximo drop e ganhe <strong>+10 pontos</strong>.'
                    : 'Escolha <strong>1 opção</strong> para o próximo drop e ganhe <strong>+10 pontos</strong>.';
            }

            grade.innerHTML = '';
            const algumVotado = propostas.some(p => p.jaVotou);
            if (algumVotado && feedbackEl && feedbackEl.hidden) {
                mostrarFeedback('Voto registrado.');
            }

            propostas.forEach((p) => {
                const card = document.createElement('article');
                card.className = p.jaVotou ? 'item-votacao selecionado' : 'item-votacao';
                card.dataset.id = p.id_proposta;

                const criadorNome = p.criador ? p.criador.nome : 'Comunidade DripLab';

                card.innerHTML = `
                    <div class="votacao-topo">
                        <h3>${p.titulo.toUpperCase()}</h3>
                    </div>
                    <div class="votacao-info">
                        <p class="votacao-descricao">${p.descricao || 'Sem descrição.'}</p>
                        <div class="votacao-tags">${montarTags(p.categoria)}</div>
                    </div>
                    <span class="votacao-criador">Criado por: ${criadorNome}</span>
                    <button type="button" class="btn-votar ${p.jaVotou ? 'votado' : ''}" data-id="${p.id_proposta}" data-acao="${p.jaVotou ? 'remover' : 'votar'}">
                        ${p.jaVotou ? 'VOTO REGISTRADO' : 'VOTAR (+10 PONTOS)'}
                    </button>
                `;

                grade.appendChild(card);
            });

            grade.querySelectorAll('.btn-votar').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const idProposta = btn.dataset.id;
                    const acao = btn.dataset.acao;
                    const tokenAtual = getToken();

                    if (!tokenAtual) {
                        window.location.href = 'login.html';
                        return;
                    }

                    btn.disabled = true;

                    try {
                        let respVoto;
                        if (acao === 'votar') {
                            respVoto = await fetch('/api/votar', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                    'Authorization': 'Bearer ' + tokenAtual
                                },
                                body: JSON.stringify({ id_proposta: idProposta })
                            });
                        } else {
                            respVoto = await fetch(`/api/votos/${idProposta}`, {
                                method: 'DELETE',
                                headers: {
                                    'Authorization': 'Bearer ' + tokenAtual
                                }
                            });
                        }

                        const resJson = await respVoto.json();
                        if (respVoto.ok) {
                            atualizarPontosLocais(resJson.pontos_usuario);
                            mostrarFeedback(resJson.mensagem || 'Voto registrado.');
                            await carregarVotacao();
                        } else {
                            mostrarFeedback(resJson.mensagem || 'Não foi possível registrar o voto.');
                        }
                    } catch (e) {
                        mostrarFeedback('Erro de conexão ao processar voto.');
                    } finally {
                        btn.disabled = false;
                    }
                });
            });
        } catch (e) {
            secao.hidden = true;
            secao.style.display = 'none';
        }
    }

    carregarVotacao();
})();
