import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import sql from 'mssql';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const PORT = Number(process.env.BOM_API_PORT || 3001);

const dbConfig = {
  server: process.env.SQL_SERVER || '',
  database: process.env.SQL_DATABASE || 'ssic',
  user: process.env.SQL_USER || '',
  password: process.env.SQL_PASSWORD || '',
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
  connectionTimeout: 10000,
  requestTimeout: 30000,
};

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: Boolean(dbConfig.server && dbConfig.user && dbConfig.password),
    database: dbConfig.database,
  });
});

app.post('/api/update-seq-bom', async (req, res) => {
  const { houseId, units } = req.body || {};

  if (!dbConfig.server || !dbConfig.user || !dbConfig.password) {
    return res.status(500).json({
      ok: false,
      error: 'ยังไม่ได้ตั้งค่า SQL_SERVER / SQL_USER / SQL_PASSWORD ในไฟล์ .env',
    });
  }

  if (!houseId || !Array.isArray(units) || units.length === 0) {
    return res.status(400).json({
      ok: false,
      error: 'ข้อมูล houseId หรือรายการ units ไม่ครบถ้วน',
    });
  }

  let pool;
  let transaction;
  try {
    pool = await sql.connect(dbConfig);
    transaction = new sql.Transaction(pool);
    await transaction.begin();

    let updatedRows = 0;
    for (const u of units) {
      const unitNoStr = String(u.unitNo).trim().padStart(2, '0');
      const seqno = Number(u.seqNo);
      const ketaSize = Number(String(u.ketaSize).replace(/[^0-9]/g, ''));
      const tumaSize = String(u.tumaSize || 'F').trim().slice(0, 1).toUpperCase();

      const request = new sql.Request(transaction);
      request.input('seqno', sql.Int, seqno);
      request.input('keta_size', sql.Int, ketaSize);
      request.input('tuma_size', sql.VarChar(4), tumaSize);
      request.input('house_id', sql.VarChar(50), String(houseId).trim());
      request.input('unit_no', sql.VarChar(10), unitNoStr);

      const result = await request.query(
        'UPDATE unit_info SET seqno = @seqno, keta_size = @keta_size, tuma_size = @tuma_size WHERE house_id = @house_id AND unit_no = @unit_no'
      );
      updatedRows += result.rowsAffected?.[0] || 0;
    }

    await transaction.commit();
    res.json({
      ok: true,
      houseId: String(houseId).trim(),
      totalUnits: units.length,
      updatedRows,
    });
  } catch (err) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // ignore rollback error
      }
    }
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปเดต SQL Server',
    });
  } finally {
    if (pool) {
      try {
        await pool.close();
      } catch {
        // ignore
      }
    }
  }
});

app.listen(PORT, () => {
  console.log(`[BOM API] Ready on http://localhost:${PORT} (DB: ${dbConfig.database})`);
});
