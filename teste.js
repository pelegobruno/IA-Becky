async function testarJaneiro() {
    console.log("Enviando requisição para o servidor local...");

    try {
        const requisicao = await fetch('http://localhost:3000/perguntar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                pergunta: "Pela teoria psicanalítica, qual é o simbolismo de cabelo curto?"
            })
        });

        console.log(`Status do servidor: ${requisicao.status}`);
        
        const dados = await requisicao.json();
        
        console.log("\n==================================");
        if (dados.resposta) {
            console.log(`🤖 Janeiro diz:\n\n${dados.resposta}`);
        } else {
            console.log(`❌ O servidor retornou um erro:`, dados);
        }
        console.log("==================================\n");

    } catch (erro) {
        console.error("Erro na conexão com o servidor:", erro);
    }
}

testarJaneiro();