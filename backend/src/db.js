const mysql= require('mysql2/promise');
const config = require('./config');
const logger = require('./logger');

let pool;
const getpool = ()=>{
    if (!pool) pool = mysql.createPool({...config.db, waitForConnections: true , connectionLimit: 10});
    return pool;
};

module.exports={
    query: (sql,params)=>getpool().query(sql,params),
    close: async()=> {
        if (!pool) return;
        try {
            await pool.end();
        } catch (err) {
            logger.error({ err }, 'failed to close the database pool');
            throw err;
        } finally {
            pool = undefined;
        }
    },
};
