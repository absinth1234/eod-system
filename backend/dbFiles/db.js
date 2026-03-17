// db.js
const sql = require('mssql');
require('dotenv').config();

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_DATABASE,
    port: parseInt(process.env.DB_PORT),
    options: {
        encrypt: false, // ustaw na false przy połączeniu lokalnym
        trustServerCertificate: true
    }
};

const poolPromise = new sql.ConnectionPool(config)
    .connect()
    .then(pool => {
        console.log('Połączono z bazą MSSQL (192.168.2.3)');
        return pool;
    })
    .catch(err => console.log('Błąd połączenia z bazą: ', err));

module.exports = { sql, poolPromise };