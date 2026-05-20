import express from 'express';
import cors from 'cors';
import { MongoClient } from 'mongodb';

// MongoDB backend para o modo online
// - Altere MONGODB_URI se você usar um servidor Mongo remoto
// - Exemplo remoto: mongodb+srv://usuario:senha@cluster0.mongodb.net
// Para rodar localmente, instale e inicie o MongoDB local e use a URL abaixo.
const app = express();
const PORT = 3334;
const MONGODB_URI = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
const DATABASE_NAME = 'viacep';

app.use(cors());
app.use(express.json());

const client = new MongoClient(MONGODB_URI);

async function connectDb() {
  await client.connect();
  return client.db(DATABASE_NAME);
}

async function getNextId(db: Awaited<ReturnType<typeof connectDb>>) {
  const counters = db.collection('counters');
  const result = await counters.findOneAndUpdate(
    { _id: 'usuarioId' },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return result.value?.seq ?? 1;
}

function normalizeCpf(value: string) {
  return value.replace(/\D/g, '');
}

type UsuarioPayload = {
  nome: string;
  email: string;
  cpf: string;
  cep?: string;
  logradouro?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  numero?: string;
  complemento?: string;
};

type ApiUser = {
  ID_US: number;
  NOME_US: string;
  EMAIL_US: string;
  CPF_US: string;
  CEP_US: string;
  LOGRADOURO_US: string;
  BAIRRO_US: string;
  CIDADE_US: string;
  ESTADO_US: string;
  NUMERO_US: string;
  COMPLEMENTO_US: string;
};

async function mapDocumentToApiUser(doc: any): Promise<ApiUser> {
  return {
    ID_US: doc.ID_US,
    NOME_US: doc.NOME_US ?? '',
    EMAIL_US: doc.EMAIL_US ?? '',
    CPF_US: doc.CPF_US ?? '',
    CEP_US: doc.CEP_US ?? '',
    LOGRADOURO_US: doc.LOGRADOURO_US ?? '',
    BAIRRO_US: doc.BAIRRO_US ?? '',
    CIDADE_US: doc.CIDADE_US ?? '',
    ESTADO_US: doc.ESTADO_US ?? '',
    NUMERO_US: doc.NUMERO_US ?? '',
    COMPLEMENTO_US: doc.COMPLEMENTO_US ?? '',
  };
}

app.get('/usuarios', async (_req, res) => {
  try {
    const db = await connectDb();
    const usuarios = db.collection('usuarios');
    const cursor = usuarios.find().sort({ ID_US: -1 });
    const docs = await cursor.toArray();
    const result = await Promise.all(docs.map(mapDocumentToApiUser));
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao consultar cadastros.' });
  }
});

app.get('/usuarios/cpf/:cpf', async (req, res) => {
  try {
    const db = await connectDb();
    const usuarios = db.collection('usuarios');
    const cpfParam = Array.isArray(req.params.cpf) ? req.params.cpf[0] : req.params.cpf;
    const normalizedCpf = normalizeCpf(cpfParam ?? '');
    const doc = await usuarios.findOne({ CPF_US: normalizedCpf });
    if (!doc) {
      return res.status(404).json({ message: 'Cadastro nao encontrado.' });
    }
    res.json(await mapDocumentToApiUser(doc));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao consultar CPF.' });
  }
});

app.post('/usuarios', async (req, res) => {
  try {
    const payload = req.body as UsuarioPayload;
    const db = await connectDb();
    const usuarios = db.collection('usuarios');

    const normalizedCpf = normalizeCpf(payload.cpf ?? '');
    const existing = await usuarios.findOne({ CPF_US: normalizedCpf });
    if (existing) {
      return res.status(409).json({ message: 'CPF já cadastrado.' });
    }

    const nextId = await getNextId(db);
    await usuarios.insertOne({
      ID_US: nextId,
      NOME_US: payload.nome,
      EMAIL_US: payload.email,
      CPF_US: normalizedCpf,
      CEP_US: payload.cep ?? '',
      LOGRADOURO_US: payload.logradouro ?? '',
      BAIRRO_US: payload.bairro ?? '',
      CIDADE_US: payload.cidade ?? '',
      ESTADO_US: payload.estado ?? '',
      NUMERO_US: payload.numero ?? '',
      COMPLEMENTO_US: payload.complemento ?? '',
    });

    res.status(201).json({ message: 'Cadastro realizado com sucesso.' });
  } catch (error) {
    console.error(error);
    if (String(error).includes('duplicate key')) {
      return res.status(409).json({ message: 'CPF já cadastrado.' });
    }
    res.status(500).json({ message: 'Erro ao cadastrar usuario.' });
  }
});

app.put('/usuarios/:id', async (req, res) => {
  try {
    const payload = req.body as UsuarioPayload;
    const db = await connectDb();
    const usuarios = db.collection('usuarios');
    const id = Number(req.params.id);
    const normalizedCpf = normalizeCpf(payload.cpf ?? '');

    const existing = await usuarios.findOne({ CPF_US: normalizedCpf, ID_US: { $ne: id } });
    if (existing) {
      return res.status(409).json({ message: 'CPF ja cadastrado por outro registro.' });
    }

    await usuarios.updateOne(
      { ID_US: id },
      {
        $set: {
          NOME_US: payload.nome,
          EMAIL_US: payload.email,
          CPF_US: normalizedCpf,
          CEP_US: payload.cep ?? '',
          LOGRADOURO_US: payload.logradouro ?? '',
          BAIRRO_US: payload.bairro ?? '',
          CIDADE_US: payload.cidade ?? '',
          ESTADO_US: payload.estado ?? '',
          NUMERO_US: payload.numero ?? '',
          COMPLEMENTO_US: payload.complemento ?? '',
        },
      },
    );

    res.json({ message: 'Cadastro atualizado com sucesso.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao atualizar cadastro.' });
  }
});

app.delete('/usuarios/:id', async (req, res) => {
  try {
    const db = await connectDb();
    const usuarios = db.collection('usuarios');
    const id = Number(req.params.id);
    await usuarios.deleteOne({ ID_US: id });
    res.json({ message: 'Cadastro excluido com sucesso.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao excluir cadastro.' });
  }
});

app.listen(PORT, () => {
  console.log(`API MongoDB online em http://localhost:${PORT}`);
  console.log(`Usando MongoDB em ${MONGODB_URI}`);
});
