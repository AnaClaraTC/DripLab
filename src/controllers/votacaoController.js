const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const { Voto, PropostaVotacao, Usuario } = require('../models');

const SESSAO_PATH = path.join(__dirname, '..', 'config', 'votacaoSessao.json');

function lerSessao() {
  try {
    if (!fs.existsSync(SESSAO_PATH)) return null;
    const raw = fs.readFileSync(SESSAO_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function salvarSessao(sessao) {
  fs.writeFileSync(SESSAO_PATH, JSON.stringify(sessao, null, 2), 'utf8');
}

function sessaoEstaAtiva(sessao, qtdPropostas) {
  if (!sessao || !sessao.data_inicio || !sessao.data_fim) return false;
  if (qtdPropostas < 2) return false;
  const agora = Date.now();
  const inicio = new Date(sessao.data_inicio).getTime();
  const fim = new Date(sessao.data_fim).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fim)) return false;
  return agora >= inicio && agora <= fim;
}

async function obterVotacaoAtiva(req, res) {
  try {
    const id_usuario = req.usuario ? req.usuario.id_usuario : null;
    const sessao = lerSessao();

    const propostas = await PropostaVotacao.findAll({
      where: { status_votacao: 'Em Votação' },
      include: [
        {
          model: Usuario,
          as: 'criador',
          attributes: ['id_usuario', 'nome', 'tipo']
        }
      ],
      order: [['id_proposta', 'ASC']]
    });

    if (!sessaoEstaAtiva(sessao, propostas.length)) {
      return res.json({ ativa: false, sessao: null, propostas: [] });
    }

    const maxVotos = propostas.length >= 4 && Number(sessao.max_votos) === 2 ? 2 : 1;

    let votosDoUsuario = [];
    if (id_usuario) {
      const idsPropostas = propostas.map(p => p.id_proposta);
      const votos = await Voto.findAll({
        where: { id_usuario, id_proposta: { [Op.in]: idsPropostas } }
      });
      votosDoUsuario = votos.map(v => v.id_proposta);
    }

    const lista = propostas.map(p => ({
      id_proposta: p.id_proposta,
      titulo: p.titulo,
      descricao: p.descricao,
      categoria: p.categoria,
      criador: p.criador,
      jaVotou: votosDoUsuario.includes(p.id_proposta)
    }));

    res.json({
      ativa: true,
      sessao: {
        data_inicio: sessao.data_inicio,
        data_fim: sessao.data_fim,
        max_votos: maxVotos
      },
      propostas: lista
    });
  } catch (erro) {
    res.status(500).json({ mensagem: 'Erro ao buscar votação ativa', erro: erro.message });
  }
}

async function obterSessaoAdmin(req, res) {
  try {
    const sessao = lerSessao();
    const propostas = await PropostaVotacao.findAll({
      where: { status_votacao: 'Em Votação' },
      include: [
        {
          model: Usuario,
          as: 'criador',
          attributes: ['id_usuario', 'nome', 'tipo']
        }
      ],
      order: [['id_proposta', 'ASC']]
    });

    const existe = Boolean(sessao && propostas.length > 0);
    res.json({
      existe,
      sessao: existe ? sessao : null,
      propostas
    });
  } catch (erro) {
    res.status(500).json({ mensagem: 'Erro ao carregar sessão de votação', erro: erro.message });
  }
}

async function criarSessaoAdmin(req, res) {
  try {
    const sessaoAtual = lerSessao();
    const existentes = await PropostaVotacao.count({ where: { status_votacao: 'Em Votação' } });
    if (sessaoAtual && existentes > 0) {
      return res.status(400).json({ mensagem: 'Já existe uma votação cadastrada. Edite a votação existente.' });
    }

    const { data_inicio, data_fim, max_votos, propostas } = req.body;
    if (!data_inicio || !data_fim) {
      return res.status(400).json({ mensagem: 'Informe a data de início e de término da votação.' });
    }
    if (new Date(data_fim) <= new Date(data_inicio)) {
      return res.status(400).json({ mensagem: 'A data de término deve ser posterior à data de início.' });
    }
    if (!Array.isArray(propostas) || propostas.length < 2 || propostas.length > 6) {
      return res.status(400).json({ mensagem: 'Cadastre entre 2 e 6 propostas para iniciar a votação.' });
    }

    for (const p of propostas) {
      if (!p.titulo || !p.titulo.trim() || !p.categoria || !p.categoria.trim()) {
        return res.status(400).json({ mensagem: 'Todas as propostas devem ter título e categoria.' });
      }
    }

    const id_usuario = req.usuario.id_usuario;
    const maxPermitido = propostas.length >= 4 && Number(max_votos) === 2 ? 2 : 1;

    await PropostaVotacao.destroy({ where: {} });

    const criadas = [];
    for (const p of propostas) {
      const nova = await PropostaVotacao.create({
        titulo: p.titulo.trim(),
        descricao: p.descricao ? p.descricao.trim() : '',
        categoria: p.categoria.trim(),
        status_votacao: 'Em Votação',
        quantidade_votos: 0,
        id_usuario
      });
      criadas.push(nova);
    }

    const novaSessao = {
      data_inicio,
      data_fim,
      max_votos: maxPermitido
    };
    salvarSessao(novaSessao);

    res.status(201).json({
      mensagem: 'Votação criada com sucesso!',
      sessao: novaSessao,
      propostas: criadas
    });
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao criar sessão de votação', erro: erro.message });
  }
}

async function editarSessaoAdmin(req, res) {
  try {
    const { data_inicio, data_fim, max_votos, propostas } = req.body;
    if (!data_inicio || !data_fim) {
      return res.status(400).json({ mensagem: 'Informe a data de início e de término da votação.' });
    }
    if (new Date(data_fim) <= new Date(data_inicio)) {
      return res.status(400).json({ mensagem: 'A data de término deve ser posterior à data de início.' });
    }
    if (!Array.isArray(propostas) || propostas.length < 2 || propostas.length > 6) {
      return res.status(400).json({ mensagem: 'A votação deve possuir entre 2 e 6 propostas.' });
    }

    for (const p of propostas) {
      if (!p.titulo || !p.titulo.trim() || !p.categoria || !p.categoria.trim()) {
        return res.status(400).json({ mensagem: 'Todas as propostas devem ter título e categoria.' });
      }
    }

    const id_usuario = req.usuario.id_usuario;
    const maxPermitido = propostas.length >= 4 && Number(max_votos) === 2 ? 2 : 1;

    const atuais = await PropostaVotacao.findAll({ where: { status_votacao: 'Em Votação' } });
    const idsEnviados = propostas.filter(p => p.id_proposta).map(p => Number(p.id_proposta));

    for (const atual of atuais) {
      if (!idsEnviados.includes(atual.id_proposta)) {
        await atual.destroy();
      }
    }

    const resultado = [];
    for (const p of propostas) {
      if (p.id_proposta) {
        const existente = await PropostaVotacao.findByPk(p.id_proposta);
        if (existente) {
          existente.titulo = p.titulo.trim();
          existente.descricao = p.descricao ? p.descricao.trim() : '';
          existente.categoria = p.categoria.trim();
          await existente.save();
          resultado.push(existente);
          continue;
        }
      }
      const nova = await PropostaVotacao.create({
        titulo: p.titulo.trim(),
        descricao: p.descricao ? p.descricao.trim() : '',
        categoria: p.categoria.trim(),
        status_votacao: 'Em Votação',
        quantidade_votos: 0,
        id_usuario
      });
      resultado.push(nova);
    }

    const sessaoAtualizada = {
      data_inicio,
      data_fim,
      max_votos: maxPermitido
    };
    salvarSessao(sessaoAtualizada);

    res.json({
      mensagem: 'Votação atualizada com sucesso!',
      sessao: sessaoAtualizada,
      propostas: resultado
    });
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao atualizar votação', erro: erro.message });
  }
}

async function listarPropostas(req, res) {
  try {
    const id_usuario = req.usuario ? req.usuario.id_usuario : null;

    const propostas = await PropostaVotacao.findAll({
      include: [
        {
          model: Usuario,
          as: 'criador',
          attributes: ['id_usuario', 'nome', 'tipo']
        }
      ],
      order: [['id_proposta', 'ASC']]
    });

    let votosDoUsuario = [];
    if (id_usuario) {
      const votos = await Voto.findAll({ where: { id_usuario } });
      votosDoUsuario = votos.map(v => v.id_proposta);
    }

    const resultado = propostas.map(p => {
      const item = p.toJSON();
      item.jaVotou = votosDoUsuario.includes(p.id_proposta);
      return item;
    });

    res.json(resultado);
  } catch (erro) {
    res.status(500).json({ mensagem: 'Erro ao listar propostas', erro: erro.message });
  }
}

async function criarProposta(req, res) {
  try {
    const { titulo, descricao, categoria, status_votacao = 'Em Votação' } = req.body;
    const id_usuario = req.usuario.id_usuario;

    if (!titulo || !categoria) {
      return res.status(400).json({ mensagem: 'Título e categoria são obrigatórios.' });
    }

    const proposta = await PropostaVotacao.create({
      titulo,
      descricao,
      categoria,
      status_votacao,
      quantidade_votos: 0,
      id_usuario
    });

    const propostaComCriador = await PropostaVotacao.findByPk(proposta.id_proposta, {
      include: [
        {
          model: Usuario,
          as: 'criador',
          attributes: ['id_usuario', 'nome', 'tipo']
        }
      ]
    });

    res.status(201).json(propostaComCriador);
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao criar proposta', erro: erro.message });
  }
}

async function deletarProposta(req, res) {
  try {
    const { id } = req.params;
    const proposta = await PropostaVotacao.findByPk(id);

    if (!proposta) {
      return res.status(404).json({ mensagem: 'Proposta não encontrada.' });
    }

    await proposta.destroy();
    res.json({ mensagem: 'Proposta excluída com sucesso!' });
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao excluir proposta', erro: erro.message });
  }
}

async function votar(req, res) {
  try {
    const id_proposta = Number(req.body.id_proposta || req.params.id);
    const id_usuario = req.usuario.id_usuario;

    if (!id_proposta) {
      return res.status(400).json({ mensagem: 'ID da proposta é obrigatório.' });
    }

    const propostasAtivas = await PropostaVotacao.findAll({
      where: { status_votacao: 'Em Votação' },
      order: [['id_proposta', 'ASC']]
    });

    const sessao = lerSessao();
    if (!sessaoEstaAtiva(sessao, propostasAtivas.length)) {
      return res.status(400).json({ mensagem: 'Não há votação ativa no momento.' });
    }

    const proposta = propostasAtivas.find(p => p.id_proposta === id_proposta);
    if (!proposta) {
      return res.status(404).json({ mensagem: 'Proposta não encontrada nesta votação.' });
    }

    const votoExistente = await Voto.findOne({
      where: { id_usuario, id_proposta }
    });

    if (votoExistente) {
      return res.status(400).json({ mensagem: 'Voto já registrado nesta proposta.' });
    }

    const maxVotos = propostasAtivas.length >= 4 && Number(sessao.max_votos) === 2 ? 2 : 1;
    const idsAtivos = propostasAtivas.map(p => p.id_proposta);

    const votosUsuario = await Voto.findAll({
      where: { id_usuario, id_proposta: { [Op.in]: idsAtivos } },
      order: [['id_voto', 'ASC']]
    });

    let trocou = false;
    if (votosUsuario.length >= maxVotos) {
      const votoAntigo = votosUsuario[0];
      const propAntiga = await PropostaVotacao.findByPk(votoAntigo.id_proposta);
      await votoAntigo.destroy();
      if (propAntiga && propAntiga.quantidade_votos > 0) {
        await PropostaVotacao.decrement('quantidade_votos', {
          by: 1,
          where: { id_proposta: propAntiga.id_proposta }
        });
      }
      trocou = true;
    }

    await Voto.create({ id_usuario, id_proposta });
    await PropostaVotacao.increment('quantidade_votos', {
      by: 1,
      where: { id_proposta }
    });

    let pontosGanhos = 0;
    if (!trocou) {
      await Usuario.increment('pontos', {
        by: 10,
        where: { id_usuario }
      });
      pontosGanhos = 10;
    }

    const usuarioAtualizado = await Usuario.findByPk(id_usuario, {
      attributes: ['id_usuario', 'pontos']
    });

    res.status(201).json({
      mensagem: trocou ? 'Voto alterado e registrado!' : 'Voto registrado! +10 pontos adicionados.',
      trocou,
      pontos_ganhos: pontosGanhos,
      pontos_usuario: usuarioAtualizado ? usuarioAtualizado.pontos : 0
    });
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao computar voto.', erro: erro.message });
  }
}

async function removerVoto(req, res) {
  try {
    const id_proposta = Number(req.params.id_proposta || req.params.id || req.body.id_proposta);
    const id_usuario = req.usuario.id_usuario;

    if (!id_proposta) {
      return res.status(400).json({ mensagem: 'ID da proposta é obrigatório.' });
    }

    const voto = await Voto.findOne({
      where: { id_usuario, id_proposta }
    });

    if (!voto) {
      return res.status(404).json({ mensagem: 'Você não possui voto registrado nesta proposta.' });
    }

    await voto.destroy();

    const proposta = await PropostaVotacao.findByPk(id_proposta);
    if (proposta && proposta.quantidade_votos > 0) {
      await PropostaVotacao.decrement('quantidade_votos', {
        by: 1,
        where: { id_proposta }
      });
    }

    const usuario = await Usuario.findByPk(id_usuario);
    if (usuario && usuario.pontos >= 10) {
      await Usuario.decrement('pontos', {
        by: 10,
        where: { id_usuario }
      });
    }

    const usuarioAtualizado = await Usuario.findByPk(id_usuario, {
      attributes: ['id_usuario', 'pontos']
    });

    res.json({
      mensagem: 'Voto removido.',
      pontos_usuario: usuarioAtualizado ? usuarioAtualizado.pontos : 0
    });
  } catch (erro) {
    res.status(400).json({ mensagem: 'Erro ao remover voto.', erro: erro.message });
  }
}

module.exports = {
  obterVotacaoAtiva,
  obterSessaoAdmin,
  criarSessaoAdmin,
  editarSessaoAdmin,
  listarPropostas,
  criarProposta,
  deletarProposta,
  votar,
  removerVoto
};
