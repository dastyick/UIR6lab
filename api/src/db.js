const mysql = require("mysql2/promise");

const dbConfig = (host, port) => ({
  host,
  port: Number(port),
  user: process.env.DB_USER || "app_user",
  password: process.env.DB_PASSWORD || "appPass123",
  database: process.env.DB_NAME || "lab6",
  waitForConnections: true,
  connectionLimit: 10,
});

const masterPool = mysql.createPool(
  dbConfig(process.env.MASTER_HOST || "mysql-master", process.env.MASTER_PORT || "3306")
);

const slavePools = [
  mysql.createPool(dbConfig(process.env.SLAVE1_HOST || "mysql-slave1", process.env.SLAVE1_PORT || "3306")),
  mysql.createPool(dbConfig(process.env.SLAVE2_HOST || "mysql-slave2", process.env.SLAVE2_PORT || "3306")),
];

let slaveIndex = 0;

function getNextSlave() {
  const pool = slavePools[slaveIndex % slavePools.length];
  slaveIndex += 1;
  return pool;
}

module.exports = {
  masterPool,
  slavePools,
  getNextSlave,
};
