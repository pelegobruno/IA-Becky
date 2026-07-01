require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Conexão direta com o Supabase para carga de dados
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Define a pasta onde vão ficar os documentos de texto
const PASTA_CONHECIMENTO = path.join(__dirname, '../conhecimento');

async function alimentarBaseDeConhecimento() {
    try {
        console.log("=========================================");
        console.log("📚 Iniciando Alimentador de Memória da Becky");
        console.log("=========================================");

        // Cria a pasta automaticamente se ela não existir
        if (!fs.existsSync(PASTA_CONHECIMENTO)) {
            fs.mkdirSync(PASTA_CONHECIMENTO);
            console.log("📂 Pasta 'conhecimento' criada na raiz do seu projeto.");
            console.log("👉 Coloque seus arquivos .txt dentro dela e execute o script novamente.");
            return;
        }

        // Lê todos os arquivos dentro da pasta
        const arquivos = fs.readdirSync(PASTA_CONHECIMENTO);
        const arquivosTxt = arquivos.filter(arq => arq.endsWith('.txt'));

        if (arquivosTxt.length === 0) {
            console.log("⚠️ Nenhum arquivo .txt encontrado dentro da pasta 'conhecimento'.");
            return;
        }

        console.log(`Found: ${arquivosTxt.length} arquivos de texto prontos para processamento.\n`);

        for (const arquivo of arquivosTxt) {
            const caminhoCompleto = path.join(PASTA_CONHECIMENTO, arquivo);
            const conteudo = fs.readFileSync(caminhoCompleto, 'utf-8');

            if (!conteudo.trim()) {
                console.log(`⏩ Ignorado: ${arquivo} está vazio.`);
                continue;
            }

            console.log(`💾 Enviando conteúdo de: ${arquivo}...`);

            // Insere diretamente na tabela do Supabase
            const { error } = await supabase
                .from('base_conhecimento')
                .insert([{
                    tipo: 'Documento Interno',
                    fonte: arquivo,
                    conteudo: conteudo.trim()
                }]);

            if (error) {
                console.error(`❌ Erro ao salvar o arquivo ${arquivo}:`, error.message);
            } else {
                console.log(`\x1b[32m✅ ${arquivo} integrado à memória de longo prazo com sucesso!\x1b[0m`);
            }
        }

        console.log("\n=========================================");
        console.log("🚀 Processo concluído! A Becky já absorveu os dados.");
        console.log("=========================================");

    } catch (erro) {
        console.error("🔥 Erro crítico durante a carga de arquivos:", erro.message);
    }
}

alimentarBaseDeConhecimento();