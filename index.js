require('dotenv').config();
const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose(); 
const { pensarEResponder } = require('./src/janeiro'); 

const app = express();
const PORT = 3000;

app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// BANCO DE DADOS
const db = new sqlite3.Database('./banco.sqlite', (err) => {
    if (!err) {
        console.log('\n=========================================');
        console.log(`🚀 Sistema Online na porta ${PORT}`);
        console.log('=========================================');
        console.log('📦 Banco de dados SQLite conectado e pronto!\n');
    }
});

// A Memória guarda o "Perfil Ativo" na conversa atual
let memoriaConversa = [];

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html')); 
});

app.post('/chat', async (req, res) => {
    try {
        const { mensagem } = req.body;
        console.log(`\n🗣️ Usuário: "${mensagem}"`);
        
        const respostaDaBecky = await pensarEResponder(mensagem, memoriaConversa);
        
        memoriaConversa.push({ remetente: 'user', mensagem: mensagem });
        memoriaConversa.push({ remetente: 'assistant', mensagem: respostaDaBecky });
        
        // Memória alongada para lembrar o perfil durante o uso
        if (memoriaConversa.length > 30) {
            memoriaConversa.shift();
            memoriaConversa.shift();
        }

        console.log("✅ Ciclo concluído. Repassando voz para interface.");
        
        const precisaManterAberto = respostaDaBecky.trim().endsWith('?') || respostaDaBecky.toLowerCase().includes('qual') || respostaDaBecky.toLowerCase().includes('quem');

        res.json({ 
            resposta: respostaDaBecky, 
            aguardandoEscolha: precisaManterAberto
        });
        
    } catch (erro) {
        console.error("❌ Erro fatal na rota /chat:", erro);
        res.status(500).json({ resposta: "Deu um erro crítico no meu servidor local." });
    }
});

app.listen(PORT, () => {});