require('dotenv').config();
const express = require('express');
const path = require('path');
const { pensarEResponder } = require('./src/janeiro'); 

const app = express();
const PORT = 3000;

app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname)); // Permite carregar recursos extras da pasta

console.log('\n=========================================');
console.log(`🚀 Servidor e Cérebro da Becky Online na porta ${PORT}`);
console.log('=========================================');

// Memória viva de curto prazo da conversa
let memoriaConversa = [];

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html')); 
});

app.post('/chat', async (req, res) => {
    try {
        const { mensagem } = req.body;
        console.log(`\n🗣️ Usuário: "${mensagem}"`);
        
        // Chama o cérebro principal (Supabase + Groq)
        const respostaDaBecky = await pensarEResponder(mensagem, memoriaConversa);
        
        memoriaConversa.push({ remetente: 'user', mensagem: mensagem });
        memoriaConversa.push({ remetente: 'assistant', mensagem: respostaDaBecky });
        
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
        res.status(500).json({ resposta: "Tive um problema na rede, Bruno. Pode repetir?" });
    }
});

app.listen(PORT, () => {});