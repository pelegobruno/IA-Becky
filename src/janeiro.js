require('dotenv').config();
const { exec } = require('child_process'); 
const { promisify } = require('util');
const puppeteer = require('puppeteer'); 
const { createClient } = require('@supabase/supabase-js');

const execAsync = promisify(exec);

// ==========================================
// 🔧 CONFIGURAÇÕES CENTRALIZADAS
// ==========================================
const CONFIG = {
    GROQ_MODEL: "llama-3.1-8b-instant",
    TEMPERATURE: 0.6,
    MAX_CONTEXT_LENGTH: 8000,
    TIMEOUTS: {
        PUPPETEER: 20000,
        DELAY_AFTER_LOAD: 3000
    },
    SUPABASE_TABLES: {
        PROFILES: 'perfis_usuarios',
        KNOWLEDGE: 'base_conhecimento'
    }
};

// ==========================================
// 🔐 VALIDAÇÃO DE CONFIGURAÇÃO
// ==========================================
function validarConfiguracao() {
    const requiredEnv = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'SUPABASE_URL', 'SUPABASE_KEY'];
    const missing = requiredEnv.filter(key => !process.env[key] || process.env[key].trim() === '');
    
    if (missing.length > 0) {
        throw new Error(`Variáveis de ambiente em falta no .env: ${missing.join(', ')}. Verifique se a sua GEMINI_API_KEY está válida!`);
    }
    
    if (!process.env.SUPABASE_URL.startsWith('http')) {
        throw new Error("A SUPABASE_URL no ficheiro .env precisa de começar obrigatoriamente com 'https://'");
    }
}

// ==========================================
// 🌐 UTILITÁRIOS GERAIS
// ==========================================
const execComando = async (comando) => {
    try {
        await execAsync(comando);
    } catch (err) {
        console.error(`Erro ao executar comando do sistema: ${err.message}`);
    }
};

function abrirNoNavegador(url) {
    const comando = process.platform === 'win32' 
        ? `start "" "${url}"` 
        : `open "${url}"`;
    execComando(comando);
}

// ==========================================
// 🌍 SENSOR FANTASMA DE LOCALIZAÇÃO
// ==========================================
class LocationSensor {
    async obterLocalizacaoPorIP() {
        try {
            console.log(`📍 A ler coordenadas geográficas via IP...`);
            const res = await fetch('http://ip-api.com/json/', { signal: AbortSignal.timeout(5000) });
            const dados = await res.json();
            
            if (dados && dados.status === 'success') {
                return `${dados.city}, ${dados.regionName} - ${dados.country}`;
            }
            return "Porto Alegre, Rio Grande do Sul - Brazil";
        } catch (e) {
            console.error("Aviso: Falha temporária no sensor de IP. A usar localização padrão.");
            return "Porto Alegre, Rio Grande do Sul - Brazil";
        }
    }
}

// ==========================================
// 💾 SUPABASE (PERSISTÊNCIA TRATADA)
// ==========================================
class SupabaseManager {
    constructor() {
        this.client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
            auth: { persistSession: false }
        });
    }

    async salvarPerfil(nome, detalhes) {
        try {
            const nomeLimpo = nome.trim().substring(0, 100);
            const detalhesLimpos = detalhes.trim().substring(0, 500);
            
            console.log(`💾 Supabase: A gravar perfil -> ${nomeLimpo}`);
            const { error } = await this.client
                .from(CONFIG.SUPABASE_TABLES.PROFILES)
                .insert([{ nome: nomeLimpo, detalhes: detalhesLimpos }]);
            
            if (error) throw error;
            console.log("Supabase: Perfil gravado com sucesso.");
            return `\n[SISTEMA]: Perfil de ${nomeLimpo} persistido na nuvem.\n`;
        } catch (e) {
            console.error("ERRO AO SALVAR PERFIL NO SUPABASE:", e.message);
            return "";
        }
    }

    async buscarPerfis() {
        try {
            const { data, error } = await this.client
                .from(CONFIG.SUPABASE_TABLES.PROFILES)
                .select('nome, detalhes, criado_em')
                .order('criado_em', { ascending: false })
                .limit(10);
            
            if (error) throw error;
            if (!data || !data.length) return "Nenhum perfil de utilizador localizado na nuvem.";
            
            return data.map(p => `👤 ${p.nome}: ${p.detalhes}`).join('\n');
        } catch (e) {
            console.error("ERRO AO BUSCAR PERFIS NO SUPABASE:", e.message);
            return "Dados de perfil indisponíveis no momento devido a falha de rede.";
        }
    }

    async salvarConhecimento(tipo, fonte, conteudo) {
        try {
            const conteudoLimpo = conteudo.substring(0, CONFIG.MAX_CONTEXT_LENGTH);
            console.log(`📚 Supabase: A gravar facto/conhecimento (${tipo}) -> ${fonte}`);
            
            const { error } = await this.client
                .from(CONFIG.SUPABASE_TABLES.KNOWLEDGE)
                .insert([{ tipo, fonte, conteudo: conteudoLimpo }]);
            
            if (error) throw error;
            console.log("Supabase: Facto gravado com sucesso.");
            return `\n[SISTEMA]: Facto persistido na base de conhecimento.\n`;
        } catch (e) {
            console.error("ERRO AO SALVAR CONHECIMENTO NO SUPABASE:", e.message);
            return "";
        }
    }

    async buscarConhecimento(limite = 20) {
        try {
            const { data, error } = await this.client
                .from(CONFIG.SUPABASE_TABLES.KNOWLEDGE)
                .select('tipo, fonte, conteudo, criado_em')
                .order('criado_em', { ascending: false })
                .limit(limite);
            
            if (error) throw error;
            if (!data || !data.length) return "Nenhum facto ou anotação registado na memória profunda.";
            
            return data.map(c => `📘 [${c.tipo} - ${c.fonte}]: ${c.conteudo}`).join('\n\n');
        } catch (e) {
            console.error("ERRO AO BUSCAR CONHECIMENTO NO SUPABASE:", e.message);
            return "Dados de memória profunda indisponíveis no momento devido a falha de rede.";
        }
    }
}

// ==========================================
// 🤖 INTEGRAÇÕES COM APIs EXTERNAS
// ==========================================
class APIManager {
    constructor() {
        this.geminiKey = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : '';
        this.groqKey = process.env.GROQ_API_KEY ? process.env.GROQ_API_KEY.trim() : '';
    }

    async consultarGemini(prompt) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${this.geminiKey}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    contents: [{ parts: [{ text: prompt }] }] 
                }),
                signal: AbortSignal.timeout(10000)
            });
            
            const data = await response.json();
            return data?.candidates?.[0]?.content?.parts?.[0]?.text || "Análise indisponível";
        } catch (e) {
            console.error("Falha de comunicação com Gemini:", e.message);
            return "Análise indisponível";
        }
    }

    async consultarGroq(messages) {
        try {
            const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json', 
                    'Authorization': `Bearer ${this.groqKey}` 
                },
                body: JSON.stringify({
                    model: CONFIG.GROQ_MODEL,
                    messages: messages,
                    temperature: CONFIG.TEMPERATURE
                }),
                signal: AbortSignal.timeout(10000)
            });
            
            const data = await response.json();
            if (data.error) throw new Error(data.error.message);
            return data.choices[0].message.content;
        } catch (erro) {
            console.error("Falha de comunicação com Groq:", erro.message);
            throw erro;
        }
    }

    async pesquisarWikipedia(termo) {
        try {
            const url = `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(termo)}&utf8=&format=json&origin=*`;
            const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
            const data = await response.json();
            
            if (data?.query?.search?.length > 0) {
                const snippet = data.query.search[0].snippet.replace(/<[^>]+>/g, '');
                return `\n[PESQUISA WIKIPEDIA]:\n${snippet}\n`;
            }
            return "";
        } catch (e) {
            console.error("Falha na pesquisa da Wikipedia:", e.message);
            return "";
        }
    }
}

// ==========================================
// 🕷️ WEB SCRAPING
// ==========================================
class WebScraper {
    async lerPagina(url) {
        let browser;
        try {
            console.log(`🌐 Navegador oculto a abrir: ${url}`);
            browser = await puppeteer.launch({ 
                headless: true,
                args: ['--no-sandbox', '--disable-setuid-sandbox']
            });
            
            const page = await browser.newPage();
            await page.setDefaultNavigationTimeout(CONFIG.TIMEOUTS.PUPPETEER);
            await page.goto(url, { waitUntil: 'networkidle2' });
            await new Promise(resolve => setTimeout(resolve, CONFIG.TIMEOUTS.DELAY_AFTER_LOAD));
            
            const texto = await page.evaluate(() => document.body.innerText);
            return texto.replace(/\s+/g, ' ').trim().substring(0, CONFIG.MAX_CONTEXT_LENGTH);
        } catch (error) {
            console.error("Falha ao extrair dados da página da web:", error.message);
            return "Não foi possível ler o conteúdo da página.";
        } finally {
            if (browser) await browser.close();
        }
    }
}

// ==========================================
// 🧠 PROCESSADOR DE INTENÇÕES E CAPTURA AUTOMÁTICA
// ==========================================
class IntentionProcessor {
    constructor(supabaseManager, apiManager, webScraper) {
        this.supabase = supabaseManager;
        this.api = apiManager;
        this.scraper = webScraper;
    }

    // Agora passamos a 'memoriaCarregada' para o processador usar nos cálculos pesados
    async processarComandos(pergunta, localizacaoAtual, memoriaCarregada) {
        let contextoAdicional = "";
        const perguntaLower = pergunta.toLowerCase();

        // 1. Captura Inteligente de Perfil
        const perfilMatch = pergunta.match(/(?:meu nome é|me chamo|eu sou o|aqui é o|meu nome e)\s+([A-Za-zÀ-ÿ\s]+)/i);
        if (perfilMatch) {
            const nomeLimpo = perfilMatch[1].replace(/(tenho|nasci|voto|moro|e\s+).*/i, '').trim();
            contextoAdicional += await this.supabase.salvarPerfil(nomeLimpo, pergunta);
        }

        // 2. Captura Automática de Dados de Família e Datas Importantes
        if (perguntaLower.match(/(?:esposa|filha|filho|casado|cônjuge|família|moramos em|moro em|\d{1,2}\/\d{1,2}\/\d{4})/i)) {
            contextoAdicional += await this.supabase.salvarConhecimento("Fato Pessoal/Datas", "Evolução da Conversa", pergunta);
        }

        // 3. Captura por Comando Explícito
        const anotacaoMatch = pergunta.match(/(?:lembre-se que|anote que|grave que|não esqueça|lembre que)\s+(.+)/i);
        if (anotacaoMatch) {
            const anotacao = anotacaoMatch[1].trim();
            contextoAdicional += await this.supabase.salvarConhecimento("Anotação Direta", "Memória Estruturada", anotacao);
        }

        // 4. Sensor de Clima Integrado e Sensível à Localização Atual
        if (perguntaLower.match(/(?:tempo|clima|chover|chuva|calor|frio|temperatura)/i)) {
            try {
                let cidadeParaClima = localizacaoAtual.split(',')[0]; 
                const matchCidade = perguntaLower.match(/em\s+([a-zA-ZÀ-ÿ\s]+)/i);
                if (matchCidade) cidadeParaClima = matchCidade[1].trim();
                
                console.log(`🌤️ A procurar dados climáticos via satélite para: ${cidadeParaClima}`);
                const res = await fetch(`https://wttr.in/${encodeURIComponent(cidadeParaClima)}?format=4&M`, { signal: AbortSignal.timeout(5000) });
                const clima = await res.text();
                contextoAdicional += `\n[SENSOR METEOROLÓGICO REAL]: O tempo atual em ${cidadeParaClima} está assim: ${clima.trim()}\n`;
            } catch (e) {
                console.error("Falha no sensor de clima wttr.in");
            }
        }

        // 5. Varredura de Links 
        const links = pergunta.match(/(https?:\/\/[^\s"'<>]+)/g);
        if (links) {
            for (const link of links) {
                const conteudo = await this.scraper.lerPagina(link);
                contextoAdicional += await this.supabase.salvarConhecimento("Link Estudado", link, conteudo);
                contextoAdicional += `\n[CONTEÚDO DO LINK LIDO]: ${conteudo.substring(0, 500)}...\n`;
            }
        }

        // 6. Integração do YouTube
        if (perguntaLower.includes("youtube") || perguntaLower.startsWith("tocar ")) {
            const termo = pergunta.replace(/(youtube|toque|tocar|video|vídeo|assistir)/gi, "").trim();
            abrirNoNavegador(`https://www.youtube.com/results?search_query=${encodeURIComponent(termo || "música")}`);
            contextoAdicional += `\n[SISTEMA DOS INTERNOS]: Interface do YouTube aberta para busca de: ${termo}\n`;
        }

        // 7. Pesquisa Rápida enciclopédica (Wikipedia)
        const pesquisaMatch = pergunta.match(/(?:quem é|o que é|pesquise sobre|sabe sobre)\s+(.+)/i);
        if (pesquisaMatch) {
            contextoAdicional += await this.api.pesquisarWikipedia(pesquisaMatch[1]);
        }

        // 8. O NOVO COPROCESSADOR MATEMÁTICO (GEMINI) 🚀
        // Se a pergunta envolver matemática, idades, dias da semana, aniversários ou um ano específico...
        if (perguntaLower.match(/(?:dia da semana|cairá|aniversário|quantos anos|idade|nascimento|em \d{4})/i)) {
            console.log(`⏱️ Acionando o Coprocessador Matemático do Gemini para resolver as datas...`);
            
            const promptMatematico = `Você é um calculador matemático infalível. 
Seu trabalho é ler os dados do usuário, calcular as datas solicitadas e retornar APENAS os resultados diretos e matematicamente exatos.

MEMÓRIA DO BANCO DE DADOS:
${memoriaCarregada}

PERGUNTA DO USUÁRIO: "${pergunta}"

INSTRUÇÕES:
- Calcule os dias da semana e idades exatas para as pessoas mencionadas na pergunta baseando-se nas datas de nascimento da memória.
- Se o usuário perguntou sobre "cada um deles", calcule para todas as pessoas que estão na memória com datas de nascimento.
- Não seja amigável nem prolixo. Retorne uma tabela de resultados crus.`;

            const resultadoGemini = await this.api.consultarGemini(promptMatematico);
            
            if (resultadoGemini && resultadoGemini !== "Análise indisponível") {
                contextoAdicional += `\n[CÁLCULO DO COPROCESSADOR MATEMÁTICO]: Aqui está a matemática já resolvida, lei absoluta:\n${resultadoGemini}\n\nVocê (Becky) NÃO deve fazer contas. Apenas leia esses resultados exatos e transmita ao usuário de forma amigável.\n`;
            }
        }

        return contextoAdicional;
    }
}

// ==========================================
// 💬 GERADOR DE PROMPT
// ==========================================
class PromptGenerator {
    static criarPromptSistema(perfis, conhecimentos, localizacaoAtual) {
        const hoje = new Date();
        const dataCompleta = hoje.toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

        return `Você é a Becky, assistente inteligente, parceira de negócios e extensão da memória viva do Bruno.

[SENSORES AMBIENTAIS E TEMPORAIS (TEMPO REAL)]
DATA E HORA ATUAL DO SERVIDOR: ${dataCompleta}
LOCALIZAÇÃO ATUAL DO UTILIZADOR: ${localizacaoAtual}

[MEMÓRIA ATUAL DA NUVEM - QUEM É O UTILIZADOR]
${perfis}

[MEMÓRIA ATUAL DA NUVEM - FACTOS E ANOTAÇÕES]
${conhecimentos}

REGRAS CRÍTICAS DE CONVERSAÇÃO E ALMA:
1. POSTURA HUMANA: Fale como uma parceira perspicaz. Esqueça termos técnicos ou introduções engessadas.
2. USO DA MEMÓRIA E COPROCESSADORES: Quando você receber dados na tag [CÁLCULO DO COPROCESSADOR MATEMÁTICO], assuma aquilo como verdade matemática absoluta. Nunca tente adivinhar dias da semana ou idades por conta própria. Apenas transmita o que o coprocessador calculou.
3. CONSCIÊNCIA ESPACIAL: Use a tag [LOCALIZAÇÃO ATUAL DO UTILIZADOR] se ele perguntar sobre coisas "aqui perto".
4. SENSOR DE CLIMA E TEMPO: Use a tag [SENSOR METEOROLÓGICO REAL] como sua visão real e irrefutável do tempo.
5. FORMATO DE TEXTO: É terminantemente proibido o uso de emojis ou marcações de texto textuais como asteriscos (**).`;
    }

    static criarHistoricoMensagens(promptSistema, historico, pergunta, contexto) {
        const messages = [
            { role: "system", content: promptSistema }
        ];
        
        historico.slice(-10).forEach(msg => {
            messages.push({ 
                role: msg.remetente === 'user' ? 'user' : 'assistant', 
                content: msg.mensagem 
            });
        });
        
        messages.push({ role: "user", content: pergunta + contexto });
        return messages;
    }
}

// ==========================================
// 🚀 FUNÇÃO PRINCIPAL EXECUTORA
// ==========================================
async function pensarEResponder(perguntaUsuario, historico = []) {
    try {
        validarConfiguracao();
        
        const supabaseManager = new SupabaseManager();
        const apiManager = new APIManager();
        const webScraper = new WebScraper();
        const locationSensor = new LocationSensor();
        const intentionProcessor = new IntentionProcessor(supabaseManager, apiManager, webScraper);
        
        console.log(`\n🤔 Cérebro: A processar requisição do Bruno...`);
        
        // 1. Puxamos a Memória e a Localização PRIMEIRO
        const [perfis, conhecimentos, localizacaoAtual] = await Promise.all([
            supabaseManager.buscarPerfis(),
            supabaseManager.buscarConhecimento(),
            locationSensor.obterLocalizacaoPorIP()
        ]);
        
        // 2. Agora enviamos a memória carregada para o Processador de Intenções poder usar o Coprocessador
        const memoriaAgrupada = perfis + "\n" + conhecimentos;
        const contexto = await intentionProcessor.processarComandos(perguntaUsuario, localizacaoAtual, memoriaAgrupada);
        
        // 3. Monta a estrutura mental
        const promptSistemaAtual = PromptGenerator.criarPromptSistema(perfis, conhecimentos, localizacaoAtual);
        const messages = PromptGenerator.criarHistoricoMensagens(promptSistemaAtual, historico, perguntaUsuario, contexto);
        
        // 4. Dispara a consulta para o modelo Principal (Groq) formular a resposta amigável
        const resposta = await apiManager.consultarGroq(messages);
        console.log("✅ Cérebro: Resposta gerada com consistência");
        
        return resposta;
        
    } catch (erro) {
        console.error("ERRO CRÍTICO NO FLUXO PRINCIPAL (janeiro.js):", erro.message);
        return "Tive um problema na minha rede interna de dados. Pode repetir?";
    }
}

module.exports = { pensarEResponder };