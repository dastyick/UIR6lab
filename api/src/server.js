const express = require("express");
const { masterPool, slavePools, getNextSlave } = require("./db");

const app = express();
app.use(express.json());

const port = Number(process.env.APP_PORT || 3000);

app.get("/health", async (_req, res) => {
  try {
    await masterPool.query("SELECT 1");
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/articles", async (req, res) => {
  const { title, price } = req.body;

  if (!title || typeof price === "undefined") {
    return res.status(400).json({
      error: "title and price are required",
    });
  }

  try {
    const [result] = await masterPool.execute("INSERT INTO articles (title, price) VALUES (?, ?)", [
      title,
      price,
    ]);

    return res.status(201).json({
      id: result.insertId,
      title,
      price,
      writtenTo: "master",
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/articles", async (_req, res) => {
  const slave = getNextSlave();

  try {
    const [rows] = await slave.query("SELECT id, title, price FROM articles ORDER BY id DESC");
    return res.json({
      source: "slave",
      count: rows.length,
      data: rows,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/replication-status", async (_req, res) => {
  try {
    const [s1] = await slavePools[0].query("SHOW REPLICA STATUS");
    const [s2] = await slavePools[1].query("SHOW REPLICA STATUS");

    const pick = (row) => ({
      sourceHost: row.Source_Host,
      sourcePort: row.Source_Port,
      ioRunning: row.Replica_IO_Running,
      sqlRunning: row.Replica_SQL_Running,
      secondsBehindSource: row.Seconds_Behind_Source,
      lastIoError: row.Last_IO_Error,
      lastSqlError: row.Last_SQL_Error,
    });

    return res.json({
      slave1: s1[0] ? pick(s1[0]) : null,
      slave2: s2[0] ? pick(s2[0]) : null,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
