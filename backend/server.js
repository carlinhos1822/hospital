
const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend")));

// =================================
// BANCO DE DADOS
// =================================
const DEFAULT_DB_FILE = path.join(__dirname, "db.json");
const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : process.env.DATA_DIR
    ? path.join(path.resolve(process.env.DATA_DIR), "db.json")
    : DEFAULT_DB_FILE;

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

    if (DB_FILE !== DEFAULT_DB_FILE && fs.existsSync(DEFAULT_DB_FILE)) {
      fs.copyFileSync(DEFAULT_DB_FILE, DB_FILE);
    } else {
      const bancoInicial = {
        usuarios: [],
        pacientes: [],
        triagens: [],
        consultas: [],
        chamadas: [],
        estoque: []
      };

      writeDB(bancoInicial);
      return bancoInicial;
    }
  }

  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));

  db.usuarios = db.usuarios || [];
  db.pacientes = db.pacientes || [];
  db.triagens = db.triagens || [];
  db.consultas = db.consultas || [];
  db.chamadas = db.chamadas || [];
  db.estoque = db.estoque || [];

  return db;
}

function writeDB(data) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}

// =================================
// CADASTRAR USUÁRIOS
// =================================
app.post("/usuarios", (req, res) => {
  try {
    const { usuario, senha, tipo } = req.body;

    if (
      typeof usuario !== "string" ||
      !usuario.trim() ||
      typeof senha !== "string" ||
      !senha ||
      typeof tipo !== "string" ||
      !tipo
    ) {
      return res.status(400).json({ erro: "Preencha todos os campos." });
    }

    const setoresPermitidos = ["atendimento", "triagem", "medico"];

    if (!setoresPermitidos.includes(tipo)) {
      return res.status(400).json({ erro: "Selecione um setor válido." });
    }

    const db = readDB();

    const existe = db.usuarios.some(
      u => u.usuario.toLowerCase() === usuario.trim().toLowerCase()
    );

    if (existe) {
      return res.status(409).json({
        erro: "Este nome de usuário já está cadastrado."
      });
    }

    const novoUsuario = {
      id: Date.now(),
      usuario: usuario.trim(),
      senha,
      tipo
    };

    db.usuarios.push(novoUsuario);
    writeDB(db);

    res.status(201).json({
      mensagem: "Usuário cadastrado com sucesso!",
      usuario: {
        id: novoUsuario.id,
        usuario: novoUsuario.usuario,
        tipo: novoUsuario.tipo
      }
    });
  } catch (erro) {
    console.error("Erro ao cadastrar usuário:", erro);
    res.status(500).json({ erro: "Não foi possível salvar o usuário." });
  }
});

// =================================
// LISTAR USUÁRIOS
// =================================
app.get("/usuarios", (req, res) => {
  try {
    const usuarios = readDB().usuarios.map(({ senha, ...u }) => u);
    res.json(usuarios);
  } catch (erro) {
    console.error("Erro ao listar usuários:", erro);
    res.status(500).json({ erro: "Não foi possível carregar os usuários." });
  }
});

// =================================
// LOGIN
// =================================
app.post("/login", (req, res) => {
  try {
    const db = readDB();
    const usuario = String(req.body.usuario || "").trim();
    const senha = req.body.senha;

    const user = db.usuarios.find(u =>
      u.usuario.toLowerCase() === usuario.toLowerCase() &&
      u.senha === senha
    );

    if (!user) {
      return res.status(401).json({ erro: "Usuário ou senha inválidos." });
    }

    res.json({
      id: user.id,
      usuario: user.usuario,
      tipo: user.tipo
    });
  } catch (erro) {
    console.error("Erro no login:", erro);
    res.status(500).json({ erro: "Erro interno ao realizar login." });
  }
});

// =================================
// CHAMADAS PARA A TV
// =================================

// Enviar paciente para a TV
app.post("/tv/chamada", (req, res) => {
  try {
    const { paciente, localTipo, localNumero } = req.body;

    if (!paciente || !String(paciente).trim()) {
      return res.status(400).json({
        erro: "Nome do paciente não informado."
      });
    }

    const chamada = {
      id: Date.now(),
      paciente: String(paciente).trim(),
      localTipo: localTipo || "GUICHÊ",
      localNumero: localNumero || "01",
      data: new Date().toISOString()
    };

    const db = readDB();
    db.chamadas.unshift(chamada);
    db.chamadas = db.chamadas.slice(0, 10);
    writeDB(db);

    res.json({
      mensagem: "Paciente chamado com sucesso!",
      chamada
    });
  } catch (erro) {
    console.error("Erro ao chamar paciente:", erro);
    res.status(500).json({
      erro: "Não foi possível chamar o paciente."
    });
  }
});

// A TV consulta a chamada atual e o histórico
app.get("/tv/chamada", (req, res) => {
  try {
    const db = readDB();

    res.set("Cache-Control", "no-store");
    res.json({
      chamada: db.chamadas[0] || null,
      historico: db.chamadas
    });
  } catch (erro) {
    console.error("Erro ao carregar chamadas:", erro);
    res.status(500).json({ erro: "Não foi possível carregar as chamadas." });
  }
});

// =================================
// CADASTRO NO ATENDIMENTO
// =================================
app.post("/atendimento", (req, res) => {
  try {
    const { nome, cpf, tipo } = req.body;

    if (!nome || !String(nome).trim()) {
      return res.status(400).json({ erro: "Informe o nome do paciente." });
    }

    const db = readDB();

    const paciente = {
      id: Date.now(),
      nome: String(nome).trim(),
      cpf: cpf || "",
      tipo: tipo || "Particular",
      status: "triagem",
      createdAt: new Date().toISOString()
    };

    db.pacientes.push(paciente);
    writeDB(db);

    res.status(201).json(paciente);
  } catch (erro) {
    console.error("Erro no atendimento:", erro);
    res.status(500).json({ erro: "Não foi possível cadastrar o paciente." });
  }
});

// =================================
// SALVAR TRIAGEM
// =================================
app.post("/triagem", (req, res) => {
  try {
    const db = readDB();
    const temperatura = Number(req.body.temperatura);

    let risco = req.body.risco;

    if (req.body.temperatura !== "" &&
        req.body.temperatura != null &&
        Number.isFinite(temperatura) &&
        temperatura >= 39) {
      risco = "vermelho";
    } else if (
      req.body.temperatura !== "" &&
      req.body.temperatura != null &&
      Number.isFinite(temperatura) &&
      temperatura >= 38
    ) {
      risco = "amarelo";
    } else if (!risco) {
      risco = "verde";
    }

    const triagem = {
      id: Date.now(),
      nome: req.body.nome,
      sintoma: req.body.sintoma || req.body.sintomas || req.body.tipo || "",
      temperatura: req.body.temperatura ?? req.body.temp ?? "",
      alergia: req.body.alergia || "",
      observacao: req.body.observacao || "",
      risco,
      status: "aguardando_medico",
      createdAt: new Date().toISOString()
    };

    db.triagens.push(triagem);
    writeDB(db);

    res.status(201).json(triagem);
  } catch (erro) {
    console.error("Erro na triagem:", erro);
    res.status(500).json({ erro: "Não foi possível salvar a triagem." });
  }
});

// =================================
// LISTAR PACIENTES
// =================================
app.get("/pacientes", (req, res) => {
  try {
    const db = readDB();

    const pacientesAtendimento = db.pacientes.map(p => ({
      ...p,
      status: p.status || "triagem"
    }));

    const pacientesTriagem = db.triagens.map(t => ({
      ...t,
      status: "triagem"
    }));

    res.json([...pacientesAtendimento, ...pacientesTriagem]);
  } catch (erro) {
    console.error("Erro ao listar pacientes:", erro);
    res.status(500).json({ erro: "Não foi possível carregar os pacientes." });
  }
});

// =================================
// LISTAR TRIAGENS
// =================================
app.get("/triagens", (req, res) => {
  try {
    res.json(readDB().triagens);
  } catch (erro) {
    console.error("Erro ao listar triagens:", erro);
    res.status(500).json({ erro: "Erro ao listar triagens." });
  }
});

// =================================
// LISTA DE MEDICAÇÕES
// =================================
app.get("/lista-medicacoes", (req, res) => {
  res.json([
    "Dipirona",
    "Paracetamol",
    "Ibuprofeno",
    "Amoxicilina",
    "Azitromicina",
    "Loratadina",
    "Omeprazol",
    "Buscopan",
    "Dramin",
    "Soro fisiológico"
  ]);
});

// =================================
// SALVAR CONSULTA
// =================================
app.post("/consulta", (req, res) => {
  try {
    const db = readDB();

    const consulta = {
      id: Date.now(),
      paciente: req.body.paciente,
      diagnostico: req.body.diagnostico,
      medicacao: req.body.medicacao,
      obs: req.body.obs,
      createdAt: new Date().toISOString()
    };

    db.consultas.push(consulta);
    writeDB(db);

    res.status(201).json(consulta);
  } catch (erro) {
    console.error("Erro na consulta:", erro);
    res.status(500).json({ erro: "Não foi possível salvar a consulta." });
  }
});

// =================================
// LISTAR CONSULTAS
// =================================
app.get("/medicacoes", (req, res) => {
  try {
    res.json(readDB().consultas);
  } catch (erro) {
    console.error("Erro ao listar consultas:", erro);
    res.status(500).json({ erro: "Erro ao listar consultas." });
  }
});

// =================================
// ESTOQUE
// =================================
app.get("/estoque", (req, res) => {
  try {
    res.json(readDB().estoque);
  } catch (erro) {
    console.error("Erro ao listar estoque:", erro);
    res.status(500).json({ erro: "Não foi possível carregar o estoque." });
  }
});

app.post("/estoque", (req, res) => {
  try {
    const db = readDB();
    const item = {
      id: Date.now(),
      nome: String(req.body.nome || "").trim(),
      categoria: String(req.body.categoria || "").trim(),
      quantidade: Number(req.body.quantidade) || 0,
      minimo: Number(req.body.minimo) || 0,
      unidade: String(req.body.unidade || "").trim(),
      validade: String(req.body.validade || "").trim(),
      lote: String(req.body.lote || "").trim(),
      local: String(req.body.local || "").trim()
    };

    if (!item.nome) {
      return res.status(400).json({ erro: "Informe o nome do item." });
    }

    db.estoque.push(item);
    writeDB(db);
    res.status(201).json(item);
  } catch (erro) {
    console.error("Erro ao cadastrar item:", erro);
    res.status(500).json({ erro: "Não foi possível cadastrar o item." });
  }
});

app.put("/estoque/:id", (req, res) => {
  try {
    const db = readDB();
    const id = Number(req.params.id);
    const index = db.estoque.findIndex(item => Number(item.id) === id);

    if (index === -1) {
      return res.status(404).json({ erro: "Item não encontrado." });
    }

    db.estoque[index] = { ...db.estoque[index], ...req.body, id };
    db.estoque[index].quantidade = Number(db.estoque[index].quantidade) || 0;
    db.estoque[index].minimo = Number(db.estoque[index].minimo) || 0;
    writeDB(db);
    res.json(db.estoque[index]);
  } catch (erro) {
    console.error("Erro ao atualizar item:", erro);
    res.status(500).json({ erro: "Não foi possível atualizar o item." });
  }
});

app.delete("/estoque/:id", (req, res) => {
  try {
    const db = readDB();
    const id = Number(req.params.id);
    const existe = db.estoque.some(item => Number(item.id) === id);

    if (!existe) {
      return res.status(404).json({ erro: "Item não encontrado." });
    }

    db.estoque = db.estoque.filter(item => Number(item.id) !== id);
    writeDB(db);
    res.status(204).send();
  } catch (erro) {
    console.error("Erro ao excluir item:", erro);
    res.status(500).json({ erro: "Não foi possível excluir o item." });
  }
});

// =================================
// HEALTH CHECK
// =================================
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// =================================
// INICIAR SERVIDOR
// =================================
if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Hospital Pro rodando na porta ${PORT}`);
  });
}

module.exports = app;
