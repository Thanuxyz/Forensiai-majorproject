import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import assert from "assert";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper function to make multipart/form-data POST requests
async function uploadDatasetFile(port, filename, contentBuffer, mimeType = "text/csv") {
  const boundary = `----ForensiAITestBoundary${Date.now()}`;
  
  const header = `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const footer = `\r\n--${boundary}--\r\n`;

  const bodyBuffer = Buffer.concat([
    Buffer.from(header, "utf8"),
    Buffer.isBuffer(contentBuffer) ? contentBuffer : Buffer.from(contentBuffer, "utf8"),
    Buffer.from(footer, "utf8")
  ]);

  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "localhost",
      port: port,
      path: "/api/datasets/upload",
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": bodyBuffer.length
      }
    }, (res) => {
      let data = "";
      res.on("data", chunk => { data += chunk; });
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on("error", reject);
    req.write(bodyBuffer);
    req.end();
  });
}

// Helper to make GET requests
async function getJson(port, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "localhost",
      port: port,
      path: path,
      method: "GET"
    }, (res) => {
      let data = "";
      res.on("data", chunk => { data += chunk; });
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on("error", reject);
    req.end();
  });
}

// Helper to make JSON POST requests
async function postJson(port, path, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "localhost",
      port: port,
      path: path,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    }, (res) => {
      let data = "";
      res.on("data", chunk => { data += chunk; });
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function runE2ETests() {
  console.log("==================================================");
  console.log("  FORENSIAI MODULE 1 & 2: E2E API INTEGRATION TESTS");
  console.log("==================================================\n");

  const TEST_PORT = 8089;
  
  // Dynamically start an instance of Express app on a dedicated test port to avoid port conflict
  const express = (await import("express")).default;
  const cors = (await import("cors")).default;
  const multer = (await import("multer")).default;
  const sqlite3 = (await import("sqlite3")).default;
  const { validateDataset, sanitizeFilename } = await import("./validator.js");
  const { profileDataset } = await import("./profiler.js");
  const { analyzePacket } = await import("./ml.js");

  const app = express();
  app.use(cors());
  app.use(express.json());

  const testDbPath = path.join(__dirname, "test_forensiai.db");
  const testArchiveDir = path.join(__dirname, "test_archive");
  if (!fs.existsSync(testArchiveDir)) fs.mkdirSync(testArchiveDir, { recursive: true });

  const testDb = new sqlite3.Database(testDbPath);

  await new Promise((resolve) => {
    testDb.serialize(() => {
      testDb.run(`CREATE TABLE IF NOT EXISTS datasets (
        dataset_id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        row_count INTEGER NOT NULL,
        column_count INTEGER NOT NULL,
        column_names TEXT NOT NULL,
        validation_status TEXT NOT NULL,
        validation_details TEXT,
        target_column TEXT,
        profile_data TEXT,
        uploaded_by TEXT DEFAULT 'anonymous',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
      testDb.run(`CREATE TABLE IF NOT EXISTS incidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT,
        sourceIp TEXT,
        destinationIp TEXT,
        userId TEXT,
        resource TEXT,
        category TEXT,
        riskLevel TEXT,
        action TEXT,
        threatScore REAL,
        raw_data TEXT
      )`, resolve);
    });
  });

  const testStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, testArchiveDir),
    filename: (req, file, cb) => {
      const safe = sanitizeFilename(file.originalname);
      cb(null, `test_${Date.now()}_${safe}`);
    }
  });
  const testUpload = multer({ storage: testStorage, limits: { fileSize: 500 * 1024 * 1024 } });

  // Register endpoints matching production server/index.js
  app.post("/api/datasets/upload", (req, res) => {
    testUpload.single("file")(req, res, async (err) => {
      if (err) return res.status(400).json({ isValid: false, status: "ERROR", errors: [{ code: "UPLOAD_ERROR", message: err.message }] });
      if (!req.file) return res.status(400).json({ isValid: false, status: "ERROR", errors: [{ code: "NO_FILE", message: "No file provided." }] });

      const filePath = req.file.path;
      const originalName = req.file.originalname;
      const uploadedBy = "TestAnalyst";

      try {
        const fileBuffer = fs.readFileSync(filePath);
        const validation = validateDataset(fileBuffer, originalName);

        if (!validation.isValid) {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          return res.status(400).json({ ...validation, uploadedBy });
        }

        const profile = profileDataset(fileBuffer);
        const targetColumn = profile.targetAnalysis?.targetColumn || null;
        const profileDataJson = JSON.stringify(profile);

        const insertSql = `
          INSERT INTO datasets (
            dataset_id, filename, storage_path, file_size, row_count, column_count, 
            column_names, validation_status, validation_details, target_column, profile_data,
            uploaded_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        await new Promise((resolve, reject) => {
          testDb.run(insertSql, [
            validation.datasetId,
            validation.filename,
            req.file.filename,
            validation.fileSize,
            validation.rowCount,
            validation.columnCount,
            JSON.stringify(validation.columns),
            validation.status,
            JSON.stringify({ checks: validation.checks, errors: validation.errors, warnings: validation.warnings }),
            targetColumn,
            profileDataJson,
            uploadedBy,
            validation.uploadTimestamp
          ], (e) => e ? reject(e) : resolve());
        });

        res.json({ success: true, ...validation, targetColumn, profile, uploadedBy });
      } catch (e) {
        res.status(500).json({ isValid: false, status: "ERROR", errors: [{ code: "INGEST_ERR", message: e.message }] });
      }
    });
  });

  app.get("/api/datasets", (req, res) => {
    testDb.all("SELECT * FROM datasets ORDER BY created_at DESC", [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows.map(r => ({
        datasetId: r.dataset_id,
        filename: r.filename,
        fileSize: r.file_size,
        rowCount: r.row_count,
        columnCount: r.column_count,
        columns: JSON.parse(r.column_names || "[]"),
        validationStatus: r.validation_status,
        validationDetails: JSON.parse(r.validation_details || "{}"),
        targetColumn: r.target_column || null,
        profile: r.profile_data ? JSON.parse(r.profile_data) : null,
        uploadedBy: r.uploaded_by,
        createdAt: r.created_at
      })));
    });
  });

  app.get("/api/datasets/:id", (req, res) => {
    testDb.get("SELECT * FROM datasets WHERE dataset_id = ?", [req.params.id], (err, r) => {
      if (err || !r) return res.status(404).json({ error: "Not found" });
      res.json({
        datasetId: r.dataset_id,
        filename: r.filename,
        fileSize: r.file_size,
        rowCount: r.row_count,
        columnCount: r.column_count,
        columns: JSON.parse(r.column_names || "[]"),
        validationStatus: r.validation_status,
        validationDetails: JSON.parse(r.validation_details || "{}"),
        targetColumn: r.target_column || null,
        profile: r.profile_data ? JSON.parse(r.profile_data) : null,
        uploadedBy: r.uploaded_by,
        createdAt: r.created_at
      });
    });
  });

  app.get("/api/datasets/:id/profile", (req, res) => {
    testDb.get("SELECT * FROM datasets WHERE dataset_id = ?", [req.params.id], (err, row) => {
      if (err || !row) return res.status(404).json({ error: "Dataset not found" });
      const filePath = path.join(testArchiveDir, row.storage_path);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File not found" });

      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = req.query.target !== undefined ? req.query.target : row.target_column;
      const profile = profileDataset(fileBuffer, { targetColumn: targetCol });
      res.json({ datasetId: row.dataset_id, filename: row.filename, targetColumn: profile.targetAnalysis?.targetColumn || null, profile });
    });
  });

  app.post("/api/datasets/:id/target", (req, res) => {
    const { targetColumn } = req.body;
    testDb.get("SELECT * FROM datasets WHERE dataset_id = ?", [req.params.id], async (err, row) => {
      if (err || !row) return res.status(404).json({ error: "Dataset not found" });
      const filePath = path.join(testArchiveDir, row.storage_path);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File not found" });

      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = targetColumn === "none" || targetColumn === "" ? null : targetColumn;
      const profile = profileDataset(fileBuffer, { targetColumn: targetCol });
      const actualTarget = profile.targetAnalysis?.targetColumn || null;
      const profileJson = JSON.stringify(profile);

      await new Promise((resolve) => {
        testDb.run(
          "UPDATE datasets SET target_column = ?, profile_data = ? WHERE dataset_id = ?",
          [actualTarget, profileJson, req.params.id],
          resolve
        );
      });

      res.json({ success: true, datasetId: req.params.id, targetColumn: actualTarget, profile });
    });
  });

  // Module 3: Preprocessing Endpoints for E2E testing
  const { MLPreprocessingPipeline, trainTestSplit } = await import("./preprocessing.js");

  app.post("/api/datasets/:id/preprocess", (req, res) => {
    testDb.get("SELECT * FROM datasets WHERE dataset_id = ?", [req.params.id], (err, row) => {
      if (err || !row) return res.status(404).json({ error: "Dataset not found" });
      const filePath = path.join(testArchiveDir, row.storage_path);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File not found" });

      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = req.body?.targetColumn !== undefined ? req.body.targetColumn : row.target_column;

      const splitResult = trainTestSplit(fileBuffer, { testSize: 0.5, randomSeed: 42, targetColumn: targetCol });
      const pipeline = new MLPreprocessingPipeline(req.body || {});
      pipeline.fit(splitResult.trainRows, targetCol);

      const trainTransform = pipeline.transform(splitResult.trainRows);
      const testTransform = pipeline.transform(splitResult.testRows);

      res.json({
        success: true,
        datasetId: req.params.id,
        targetColumn: targetCol,
        splitStats: splitResult.splitStats,
        featureSchema: pipeline.featureSchema,
        shapes: {
          trainRowsCount: trainTransform.rowCount,
          testRowsCount: testTransform.rowCount,
          featureDimension: pipeline.featureSchema.length
        },
        serializedPipeline: pipeline.serialize(),
        pythonSklearnSpec: pipeline.exportPythonSklearnSpec()
      });
    });
  });

  app.post("/api/datasets/:id/pipeline/transform", (req, res) => {
    const { samples, pipelineState } = req.body || {};
    try {
      const pipeline = MLPreprocessingPipeline.deserialize(pipelineState);
      const transformed = pipeline.transform(samples);
      res.json({
        success: true,
        featureCount: pipeline.featureSchema.length,
        rowCount: transformed.rowCount,
        X: transformed.X,
        y: transformed.y
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  const server = app.listen(TEST_PORT);

  let passed = 0;
  let total = 0;

  function assertTest(name, condition, msg) {
    total++;
    if (condition) {
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${name} - ${msg}`);
    }
  }

  try {
    // 1. Valid CSV Upload with Auto Profiling
    const validCSV = "timestamp,sourceIp,destinationIp,action,riskLevel\n2026-09-02T12:00:00Z,10.0.0.1,10.0.0.2,Login,Low\n2026-09-02T12:01:00Z,10.0.0.3,10.0.0.4,Scan,High";
    const res1 = await uploadDatasetFile(TEST_PORT, "network_logs.csv", validCSV);
    assertTest("E2E Valid CSV Upload returns 200 and VALID status", res1.status === 200 && res1.data.status === "VALID", JSON.stringify(res1.data));
    assertTest("E2E Valid CSV row count and columns", res1.data.rowCount === 2 && res1.data.columnCount === 5, `Expected 2 rows & 5 cols, got ${res1.data.rowCount} rows`);
    assertTest("E2E Valid CSV returns calculated statistical profile", res1.data.profile && res1.data.profile.summary.totalRows === 2, "Profile summary exists");
    const validDatasetId = res1.data.datasetId;

    // 2. Malformed CSV Upload (unequal columns)
    const malformedCSV = "timestamp,sourceIp,action\n2026-09-02,1.1.1.1\n2026-09-02,2.2.2.2,Extra,Fields,Here";
    const res2 = await uploadDatasetFile(TEST_PORT, "broken.csv", malformedCSV);
    assertTest("E2E Malformed CSV returns 400 and INVALID status", res2.status === 400 && res2.data.status === "INVALID", JSON.stringify(res2.data));

    // 3. Duplicate Columns CSV
    const duplicateColsCSV = "timestamp,sourceIp,timestamp\n2026-09-02,1.1.1.1,2026-09-02";
    const res3 = await uploadDatasetFile(TEST_PORT, "duplicates.csv", duplicateColsCSV);
    assertTest("E2E Duplicate Columns returns 400 with DUPLICATE_COLUMNS", res3.status === 400 && res3.data.errors.some(e => e.code === "DUPLICATE_COLUMNS"), JSON.stringify(res3.data));

    // 4. Invalid File Extension (.exe)
    const res4 = await uploadDatasetFile(TEST_PORT, "trojan.exe", "MZ\x90\x00\x03\x00\x00\x00", "application/x-msdownload");
    assertTest("E2E Invalid Extension returns 400 with INVALID_EXTENSION", res4.status === 400 && res4.data.errors.some(e => e.code === "INVALID_EXTENSION"), JSON.stringify(res4.data));

    // 5. Empty File Upload
    const res5 = await uploadDatasetFile(TEST_PORT, "empty.csv", "");
    assertTest("E2E Empty File returns 400 with EMPTY_FILE", res5.status === 400 && res5.data.errors.some(e => e.code === "EMPTY_FILE"), JSON.stringify(res5.data));

    // 6. Binary / Invalid Encoding
    const binaryData = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x00, 0x00, 0x01]);
    const res6 = await uploadDatasetFile(TEST_PORT, "binary.csv", binaryData);
    assertTest("E2E Binary data returns 400 with INVALID_ENCODING", res6.status === 400 && res6.data.errors.some(e => e.code === "INVALID_ENCODING"), JSON.stringify(res6.data));

    // 7. GET /api/datasets
    const resList = await getJson(TEST_PORT, "/api/datasets");
    assertTest("E2E GET /api/datasets returns persisted valid dataset", resList.status === 200 && resList.data.length >= 1, `Count: ${resList.data?.length}`);
    assertTest("E2E dataset contains sanitized metadata without file system path", resList.data[0].datasetId === validDatasetId && !resList.data[0].storagePath, "Check properties");

    // 8. GET /api/datasets/:id
    const resGet = await getJson(TEST_PORT, `/api/datasets/${validDatasetId}`);
    assertTest("E2E GET /api/datasets/:id retrieves specific dataset", resGet.status === 200 && resGet.data.datasetId === validDatasetId, JSON.stringify(resGet.data));

    // 9. Module 2: GET /api/datasets/:id/profile
    const resProfile = await getJson(TEST_PORT, `/api/datasets/${validDatasetId}/profile`);
    assertTest("E2E GET /api/datasets/:id/profile returns full profile", resProfile.status === 200 && resProfile.data.profile.summary.totalRows === 2, JSON.stringify(resProfile.data));

    // 10. Module 2: POST /api/datasets/:id/target (Configuring target column)
    const resTarget = await postJson(TEST_PORT, `/api/datasets/${validDatasetId}/target`, { targetColumn: "riskLevel" });
    assertTest("E2E POST /api/datasets/:id/target updates target and class distribution", resTarget.status === 200 && resTarget.data.targetColumn === "riskLevel" && resTarget.data.profile.targetAnalysis.isTargetSupervised, JSON.stringify(resTarget.data));

    // 11. Module 3: POST /api/datasets/:id/preprocess (Leakage-free train/test fit and transform)
    const resPreproc = await postJson(TEST_PORT, `/api/datasets/${validDatasetId}/preprocess`, {
      targetColumn: "riskLevel",
      scalerType: "StandardScaler"
    });
    assertTest("E2E POST /api/datasets/:id/preprocess fits pipeline on training split", resPreproc.status === 200 && resPreproc.data.shapes.featureDimension > 0, JSON.stringify(resPreproc.data));
    assertTest("E2E Preprocessing produces valid serialized pipeline", resPreproc.data.serializedPipeline && resPreproc.data.serializedPipeline.version === "1.0.0", "Check pipeline state");

    // 12. Module 3: POST /api/datasets/:id/pipeline/transform (Live inference transformation)
    const inferenceSample = {
      timestamp: "2026-09-02T15:00:00Z",
      sourceIp: "192.168.1.50",
      destinationIp: "10.0.0.1",
      action: "NewUnseenAction", // Unknown category test
      riskLevel: "Low"
    };
    const resTransform = await postJson(TEST_PORT, `/api/datasets/${validDatasetId}/pipeline/transform`, {
      samples: inferenceSample,
      pipelineState: resPreproc.data.serializedPipeline
    });
    assertTest("E2E Live inference transforms sample record with zero NaNs", resTransform.status === 200 && resTransform.data.X[0].every(v => !isNaN(v)), JSON.stringify(resTransform.data));

  } finally {
    server.close();
    testDb.close();
    // Clean up test files
    try {
      if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
      if (fs.existsSync(testArchiveDir)) fs.rmSync(testArchiveDir, { recursive: true, force: true });
    } catch (e) {}
  }

  console.log("\n==================================================");
  console.log(`  E2E TEST RESULTS: ${passed} / ${total} passed.`);
  console.log("==================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runE2ETests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
