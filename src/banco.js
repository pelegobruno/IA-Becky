const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

async function iniciarBanco() {
    const db = await open({
        filename: './becky.db',
        driver: sqlite3.Database
    });

    await db.exec(`
        CREATE TABLE IF NOT EXISTS historico (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            remetente TEXT,
            mensagem TEXT,
            data DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    return db;
}

module.exports = { iniciarBanco };