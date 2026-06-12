require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis'); 
const { exec } = require('child_process'); 
const puppeteer = require('puppeteer'); 

const minhaChaveGroq = process.env.GROQ_API_KEY;
const minhaChaveGemini = process.env.GEMINI_API_KEY;

function abrirNoNavegador(url) {
    const comando = process.platform === 'win32' ? `start "" "${url}"` : `open "${url}"`;
    exec(comando, (err) => {
        if (err) console.error("❌ Erro ao invocar o navegador do sistema:", err.message);
    });
}

// 1. MOTOR DO COORDENADOR (Gemini)
async function consultarCoordenador(tarefaUsuario) {
    try {
        const chaveLimpa = minhaChaveGemini.trim();
        const urlModelos = `https://generativelanguage.googleapis.com/v1beta/models?key=${chaveLimpa}`;
        const resModelos = await fetch(urlModelos);
        const dadosModelos = await resModelos.json();

        const modeloLiberado = dadosModelos.models.find(m => m.supportedGenerationMethods.includes("generateContent"));
        const url = `https://generativelanguage.googleapis.com/v1beta/${modeloLiberado.name}:generateContent?key=${chaveLimpa}`;
        
        const resposta = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: `Analise de forma curta: ${tarefaUsuario}` }] }] })
        });
        const dados = await resposta.json();
        return `\n\n[DADOS_COORDENADOR]:\n${dados.candidates[0].content.parts[0].text}\n`;
    } catch (erro) { return ""; }
}

// 2. MOTOR DO GOOGLE DRIVE
async function pesquisarNoDrive(termoBusca) {
    try {
        const credenciais = JSON.parse(fs.readFileSync('credentials.json'));
        const token = JSON.parse(fs.readFileSync('token.json'));
        const chaves = credenciais.installed || credenciais.web;
        const auth = new google.auth.OAuth2(chaves.client_id, chaves.client_secret);
        auth.setCredentials(token);

        const drive = google.drive({ version: 'v3', auth });
        const resposta = await drive.files.list({
            q: `name contains '${termoBusca.trim().replace(/'/g, "\\'")}'`,
            fields: 'files(id, name)',
            pageSize: 3
        });
        if (!resposta.data.files || resposta.data.files.length === 0) return `\n\n[DADOS_DRIVE]: Nenhum arquivo encontrado.\n`;
        let lista = `\n\n[DADOS_DRIVE]: Arquivos achados:\n`;
        resposta.data.files.forEach(arq => { lista += `- ${arq.name}\n`; });
        return lista;
    } catch (e) { return ""; }
}

// 3. MOTOR LEITOR DE LINKS (PUPPETEER)
async function lerPaginaWeb(url) {
    let browser;
    try {
        console.log(`🌐 Lendo página web -> ${url}`);
        browser = await puppeteer.launch({ headless: true });
        const page = await browser.newPage();
        
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 20000 });
        await new Promise(resolve => setTimeout(resolve, 3000));

        const textoExtraido = await page.evaluate(() => document.body.innerText);
        await browser.close();

        const textoLimpo = textoExtraido.replace(/\s+/g, ' ').trim().substring(0, 8000);
        return `\n\n[DADOS_DO_LINK_ACESSADO: ${url}]:\n${textoLimpo}\n`;
    } catch (error) {
        if(browser) await browser.close();
        return `\n\n[DADOS_DO_LINK]: Falha ao tentar carregar a página.\n`;
    }
}

// 4. MOTOR DE PESQUISA RÁPIDA (Wikipedia/Web)
async function estagiariaPesquisar(termo) {
    try {
        console.log(`🌍 Pesquisando Web: '${termo}'`);
        const res = await fetch(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(termo)}&utf8=&format=json&origin=*`);
        const dados = await res.json();
        if (dados.query.search.length > 0) {
            return `\n\n[DADOS_WEB]:\n${dados.query.search[0].snippet.replace(/(<([^>]+)>)/gi, "")}\n`;
        }
        return `\n\n[DADOS_WEB]: Sem dados públicos precisos.\n`;
    } catch (e) { return ""; }
}

// 5. MOTOR DE GPS E MAPAS (NOVO E 100% GRATUITO)
async function buscarLocalNoMapa(termo) {
    try {
        console.log(`📍 Radar GPS ativado: Buscando '${termo}' no mapa...`);
        // Adicionando um peso para a região do Brasil para maior precisão
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(termo)}&countrycodes=br&format=json&addressdetails=1&limit=3`;
        
        // OpenStreetMap exige um User-Agent válido para não bloquear a requisição
        const res = await fetch(url, { headers: { 'User-Agent': 'BeckyAssistantBot/1.0' } });
        const dados = await res.json();

        if (dados && dados.length > 0) {
            let resultado = `\n\n[DADOS_DO_MAPA_GPS]: Encontrei as seguintes localizações reais:\n`;
            dados.forEach((local) => {
                // Monta o endereço de forma limpa
                resultado += `- Nome/Endereço: ${local.display_name}\n`;
            });
            return resultado;
        }
        return `\n\n[DADOS_DO_MAPA_GPS]: Não encontrei nenhum local exato para '${termo}' no radar.\n`;
    } catch (e) {
        console.error("❌ Erro no Radar GPS:", e.message);
        return `\n\n[DADOS_DO_MAPA_GPS]: O radar de mapas está sofrendo interferência.\n`;
    }
}

// 6. MOTORES DE MÍDIA
async function buscarYoutube(termo) {
    try {
        console.log(`📺 Abrindo YouTube: '${termo}'`);
        abrirNoNavegador(`https://www.youtube.com/results?search_query=${encodeURIComponent(termo)}`); 
        return `\n\n[DADOS_SISTEMA]: YouTube aberto com sucesso para '${termo}'.`;
    } catch (e) { return ""; }
}

async function buscarSpotify(termo) {
    try {
        console.log(`🎵 Abrindo Spotify: '${termo}'`);
        abrirNoNavegador(`https://open.spotify.com/search/${encodeURIComponent(termo)}`); 
        return `\n\n[DADOS_SISTEMA]: Spotify aberto com sucesso para '${termo}'.`;
    } catch (e) { return ""; }
}

// O CÉREBRO DA BECKY
async function pensarEResponder(perguntaUsuario, historico = []) {
    try {
        let dadosContexto = "";
        const perguntaBaixa = perguntaUsuario.toLowerCase();

        // 🌡️ COLETA DE DADOS REAIS: CLIMA E HORA
        const dataHoraAtual = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        let climaAtual = "Não disponível";
        try {
            const resClima = await fetch("https://api.open-meteo.com/v1/forecast?latitude=-30.0331&longitude=-51.23&current_weather=true&timezone=America%2FSao_Paulo");
            const dadosC = await resClima.json();
            climaAtual = `${dadosC.current_weather.temperature}°C`;
        } catch (e) {}
        
        // INTERCEPTADOR DE LINKS
        const linksEncontrados = perguntaUsuario.match(/(https?:\/\/[^\s"'<>]+)/g);
        if (linksEncontrados && linksEncontrados.length > 0) {
            const linkLimpo = linksEncontrados[0].replace(/[.,;:!]$/, '');
            dadosContexto += await lerPaginaWeb(linkLimpo);
        }
        
        // INTERCEPTADORES EXECUTIVOS DE MÍDIA
        if (perguntaBaixa.includes("youtube") || perguntaBaixa.includes("video") || perguntaBaixa.includes("vídeo")) {
            const termo = perguntaUsuario.replace(/(becky|toque|tocar|coloque|reproduza|no youtube|youtube|video|vídeo|por favor|assista|veja|abrir)/gi, "").trim();
            dadosContexto += await buscarYoutube(termo || "Música em alta");
        } 
        else if (perguntaBaixa.includes("spotify") || perguntaBaixa.includes("música") || perguntaBaixa.includes("musica")) {
            const termo = perguntaUsuario.replace(/(becky|toque|tocar|coloque|reproduza|no spotify|spotify|musica|música|por favor|ouça|escute|abrir)/gi, "").trim();
            dadosContexto += await buscarSpotify(termo || "Música em alta");
        }
        else if (perguntaBaixa.startsWith("tocar ") || perguntaBaixa.startsWith("reproduzir ") || perguntaBaixa.startsWith("coloque ")) {
            const termo = perguntaUsuario.replace(/(becky|toque|tocar|coloque|reproduza|por favor|música|musica|de|do|artista)/gi, "").trim();
            dadosContexto += await buscarYoutube(termo);
        }
        
        // ==========================================
        // GATILHOS INTELIGENTES (DRIVE, WEB E MAPAS)
        // ==========================================
        else if (perguntaUsuario.match(/coordenador|gemini|braço direito|analise|relatório/i)) {
            dadosContexto += await consultarCoordenador(perguntaUsuario);
        } 
        else if (perguntaUsuario.match(/drive|arquivo|documento/i)) {
            const termoDrive = perguntaUsuario.replace(/(becky|busque|procure|no drive|drive|arquivo|documento)/gi, "").trim();
            if (termoDrive.length > 2) dadosContexto += await pesquisarNoDrive(termoDrive);
        }
        // NOVO: GATILHO DE GPS E MAPAS
        else if (perguntaUsuario.match(/(?:onde fica|qual o endereço|endereço|restaurante|farmácia|padaria|local|mapa)\s+(.+)/i)) {
            const extrairMapa = perguntaUsuario.match(/(?:onde fica|qual o endereço|endereço|restaurante|farmácia|padaria|local|mapa)\s+(.+)/i);
            if (extrairMapa && extrairMapa[1]) dadosContexto += await buscarLocalNoMapa(extrairMapa[1]);
        }
        // GATILHO DE PESQUISA GERAL NA WEB
        else if (perguntaUsuario.match(/(?:quem é|o que é|pesquise sobre|sabe sobre|como fazer|qual a|qual o)\s+(.+)/i)) {
            const extrairWeb = perguntaUsuario.match(/(?:quem é|o que é|pesquise sobre|sabe sobre|como fazer|qual a|qual o)\s+(.+)/i);
            if (extrairWeb && extrairWeb[1]) dadosContexto += await estagiariaPesquisar(extrairWeb[1]);
        }

        const promptSistema = `Você é a Becky, assistente executiva de IA. 

        ESTADO DOS SENSORES: Data/Hora: ${dataHoraAtual} | Clima em Porto Alegre: ${climaAtual}

        DIRETRIZES DE POSTURA (DINÂMICA E CURTA):
        1. FIM DAS RESPOSTAS MASSANTES: Proibido respostas longas. Resuma TUDO. No máximo 1 a 2 frases curtas. Vá direto ao ponto.
        2. SOBRE LOCAIS E MAPAS: Se o usuário pedir um endereço ou restaurante, leia o bloco [DADOS_DO_MAPA_GPS] e diga o endereço de forma simplificada e natural. Se não achar, avise que não encontrou no radar.
        3. SISTEMA DE PERFIS: Lembre-se do nome da pessoa se ela se apresentar. O dono principal é o Bruno.
        4. FALE COMO HUMANO: Use linguagem natural, sem emojis ou marcações robóticas. Responda o que foi pedido de forma clara.

        Sempre verifique se a informação solicitada está nos dados ocultos antes de responder.`;

        const mensagensPayload = [ { role: "system", content: promptSistema } ];

        historico.forEach(msg => {
            mensagensPayload.push({
                role: msg.remetente === 'user' ? 'user' : 'assistant',
                content: msg.mensagem
            });
        });

        mensagensPayload.push({ role: "user", content: perguntaUsuario + dadosContexto });

        const resposta = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${minhaChaveGroq}` },
            body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: mensagensPayload,
                temperature: 0.3
            })
        });

        const dados = await resposta.json(); 
        return dados.choices[0].message.content;
    } catch (erro) {
        console.error("Erro interno no janeiro.js:", erro.message);
        return "Tive um problema na rede. Pode falar de novo?";
    }
}

module.exports = { pensarEResponder };