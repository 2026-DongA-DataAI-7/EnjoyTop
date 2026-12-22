const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: 'project-db-campus.smhrd.com',
  port: 3312,
  user: 'sc_25K_DA7_p2_1',
  password: 'smhrd1',
  database: 'sc_25K_DA7_p2_1',

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = db;