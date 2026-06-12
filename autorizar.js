const fs = require('fs');
const { google } = require('googleapis');
const express = require('express');

const app = express();
const PORTA = 3001;

// O escopo de "Leitura" - A Becky só poderá ler, nunca apagar ou modificar seus arquivos
const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

fs.readFile('credentials.json', (err, content) => {
    if (err) {
        return console.log('❌ Erro: O arquivo credentials.json não foi encontrado na pasta raiz!', err);
    }
    
    const credenciais = JSON.parse(content);
    // Identifica se você criou como Desktop ou Web
    const chaves = credenciais.installed || credenciais.web; 
    
    const oAuth2Client = new google.auth.OAuth2(
        chaves.client_id, 
        chaves.client_secret, 
        `http://localhost:${PORTA}/callback`
    );

    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent', // Força a liberação do token vitalício
        scope: SCOPES,
    });

    console.log('\n======================================================');
    console.log('🔐 AUTORIZAÇÃO DE SEGURANÇA DO GOOGLE DRIVE');
    console.log('======================================================');
    console.log('1. Segure a tecla CTRL e clique no link abaixo para abrir no navegador:');
    console.log('\n' + authUrl + '\n');
    console.log('======================================================\n');

    app.get('/callback', async (req, res) => {
        const codigo = req.query.code;
        if (codigo) {
            try {
                const { tokens } = await oAuth2Client.getToken(codigo);
                fs.writeFileSync('token.json', JSON.stringify(tokens));
                
                res.send('<h1 style="color: green; text-align: center; margin-top: 50px;">✅ Autorização Concluída!</h1><p style="text-align: center;">A Becky já tem o crachá de acesso ao seu Drive. Você pode fechar esta aba e voltar para o VS Code.</p>');
                
                console.log('✅ SUCESSO! O arquivo token.json foi gerado e salvo na sua pasta.');
                console.log('Pode parar este script apertando Ctrl + C no terminal.');
                
                // Fecha o servidor automaticamente após 2 segundos
                setTimeout(() => process.exit(0), 2000); 
            } catch (error) {
                res.send('❌ Erro ao gerar token: ' + error.message);
                console.error('Erro:', error.message);
            }
        }
    });

    app.listen(PORTA, () => {
        console.log(`⏳ Servidor de autorização aguardando na porta ${PORTA}...`);
    });
});