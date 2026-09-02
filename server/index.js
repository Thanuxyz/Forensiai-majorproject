import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import sqlite3 from "sqlite3";
import fs from "fs";
import path from "path";
<<<<<<< HEAD
import { fileURLToPath } from "url";
import csv from "csv-parser";
import multer from "multer";
import { analyzePacket } from "./ml.js";
import { validateDataset, sanitizeFilename, generateDatasetId } from "./validator.js";
import { profileDataset } from "./profiler.js";
import { MLPreprocessingPipeline, trainTestSplit } from "./preprocessing.js";
=======
import csv from "csv-parser";
import multer from "multer";
import { analyzePacket } from "./ml.js";
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b

const app = express();
const PORT = 8080;
const SECRET_KEY = "cyber_stealth_secret_2024";

<<<<<<< HEAD
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- DATABASE & STORAGE INITIALIZATION ---
const PERSISTENT_PATH = process.env.RENDER_DISK_PATH || __dirname;
const dbPath = path.join(PERSISTENT_PATH, "forensiai.db");
const archiveDir = path.join(PERSISTENT_PATH, "archive");

if (!fs.existsSync(archiveDir)) {
  fs.mkdirSync(archiveDir, { recursive: true });
  console.log(`📁 Archive Directory Created: ${archiveDir}`);
}

// Configure Multer for secure uploads with sanitized filenames
=======
// Configure Multer for large uploads
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, archiveDir);
  },
  filename: (req, file, cb) => {
<<<<<<< HEAD
    const safeName = sanitizeFilename(file.originalname);
    cb(null, `upload_${Date.now()}_${safeName}`);
=======
    cb(null, `upload_${Date.now()}_${file.originalname}`);
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 } // Support up to 500MB forensic files
});

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

<<<<<<< HEAD
=======
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- DATABASE INITIALIZATION (Render-Ready) ---
const PERSISTENT_PATH = process.env.RENDER_DISK_PATH || __dirname;
const dbPath = path.join(PERSISTENT_PATH, "forensiai.db");
const archiveDir = path.join(PERSISTENT_PATH, "archive");

if (!fs.existsSync(archiveDir)) {
  fs.mkdirSync(archiveDir, { recursive: true });
  console.log(`📁 Archive Directory Created: ${archiveDir}`);
}

>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
const db = new sqlite3.Database(dbPath);

// Enable high-concurrency WAL mode and set a busy timeout
db.serialize(() => {
  db.run('PRAGMA journal_mode = WAL;');
  db.run('PRAGMA busy_timeout = 5000;');

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT DEFAULT 'Analyst'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS incidents (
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
  )`);

<<<<<<< HEAD
  // Datasets Table for Module 1 (Dataset Ingestion & Validation) & Module 2 (Dataset Profiling)
  db.run(`CREATE TABLE IF NOT EXISTS datasets (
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

  // Preprocessing Pipelines Table for Module 3 (ML Preprocessing Pipeline)
  db.run(`CREATE TABLE IF NOT EXISTS preprocessing_pipelines (
    pipeline_id TEXT PRIMARY KEY,
    dataset_id TEXT NOT NULL,
    target_column TEXT,
    config TEXT NOT NULL,
    feature_schema TEXT NOT NULL,
    feature_metadata TEXT NOT NULL,
    serialized_pipeline TEXT NOT NULL,
    train_shape TEXT,
    test_shape TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

=======
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
  // Optimized Indexes for High-Performance Queries
  db.run(`CREATE INDEX IF NOT EXISTS idx_timestamp ON incidents(timestamp)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_risk ON incidents(riskLevel)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_category ON incidents(category)`);
<<<<<<< HEAD
  db.run(`CREATE INDEX IF NOT EXISTS idx_dataset_created ON datasets(created_at)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_pipeline_dataset ON preprocessing_pipelines(dataset_id)`);
  db.run(`ALTER TABLE datasets ADD COLUMN target_column TEXT`, () => {});
  db.run(`ALTER TABLE datasets ADD COLUMN profile_data TEXT`, () => {});
=======
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
});

// Set longer busy timeout to handle background ingestion locks more gracefully
db.run('PRAGMA busy_timeout = 30000;');

// --- AUTH MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.sendStatus(401);

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      console.error("❌ JWT Verification Error:", err.message);
      return res.sendStatus(403);
    }
    req.user = user;
    next();
  });
};

<<<<<<< HEAD
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) {
    req.user = null;
    return next();
  }
  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (!err && user) {
      req.user = user;
    } else {
      req.user = null;
    }
    next();
  });
};

=======
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
// --- AUTH ENDPOINTS ---
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;
  const hashedPassword = await bcrypt.hash(password, 10);
  db.run("INSERT INTO users (username, password) VALUES (?, ?)", [username, hashedPassword], (err) => {
    if (err) return res.status(400).json({ error: "Username already exists" });
    res.status(201).json({ message: "Analyst registered" });
  });
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  console.log(`🔐 Login Attempt: ${username}`);
  db.get("SELECT * FROM users WHERE username = ?", [username], async (err, user) => {
    if (err) {
      console.error("❌ Login DB Error:", err);
      return res.status(500).json({ error: "Auth System Error" });
    }
    if (!user) return res.status(400).json({ error: "Analyst not found" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: "Invalid credentials" });
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, SECRET_KEY, { expiresIn: "24h" });
    console.log(`✅ Login Success: ${username}`);
    res.json({ token, user: { username: user.username, role: user.role } });
  });
});

<<<<<<< HEAD
// --- MODULE 1: DATASET INGESTION & VALIDATION ENDPOINTS ---

app.post("/api/datasets/upload", optionalAuth, (req, res) => {
  upload.single("file")(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      console.error("❌ Multer Upload Error:", err);
      return res.status(400).json({
        isValid: false,
        status: "ERROR",
        errors: [{ code: "UPLOAD_ERROR", message: `Upload Error: ${err.message}` }],
        warnings: [],
        checks: { fileSize: { passed: false, message: err.message } }
      });
    } else if (err) {
      console.error("❌ Unknown Upload Error:", err);
      return res.status(500).json({
        isValid: false,
        status: "ERROR",
        errors: [{ code: "SYSTEM_ERROR", message: "Forensic Uplink Interrupted" }],
        warnings: [],
        checks: {}
      });
    }

    if (!req.file) {
      return res.status(400).json({
        isValid: false,
        status: "ERROR",
        errors: [{ code: "NO_FILE", message: "No dataset file provided for ingestion." }],
        warnings: [],
        checks: {}
      });
    }

    const filePath = req.file.path;
    const originalName = req.file.originalname;
    const uploadedBy = req.user ? req.user.username : "Analyst";

    try {
      const fileBuffer = fs.readFileSync(filePath);
      const validation = validateDataset(fileBuffer, originalName);

      // If invalid or error, delete uploaded file and return failure details
      if (!validation.isValid) {
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch (cleanupErr) {
          console.error("Failed to cleanup invalid file:", cleanupErr);
        }

        return res.status(400).json({
          ...validation,
          uploadedBy
        });
      }

      // Valid or Warning: Store dataset metadata in SQLite and compute statistical profile
      const datasetId = validation.datasetId;
      const columnsJson = JSON.stringify(validation.columns);
      const validationDetailsJson = JSON.stringify({
        checks: validation.checks,
        errors: validation.errors,
        warnings: validation.warnings
      });

      // Module 2: Calculate Initial Dataset Profile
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
        db.run(insertSql, [
          datasetId,
          validation.filename,
          req.file.filename,
          validation.fileSize,
          validation.rowCount,
          validation.columnCount,
          columnsJson,
          validation.status,
          validationDetailsJson,
          targetColumn,
          profileDataJson,
          uploadedBy,
          validation.uploadTimestamp
        ], (dbErr) => {
          if (dbErr) reject(dbErr);
          else resolve();
        });
      });

      console.log(`✅ Dataset Ingested & Validated: ${validation.filename} (${validation.status}) - ID: ${datasetId}`);

      // Background Stream Indexing into Incidents Table (Preserving rule-based system)
      setImmediate(async () => {
        let count = 0;
        const SUPER_BULK_SIZE = 1000;
        let buffer = [];

        try {
          db.run('PRAGMA synchronous = OFF;');
          db.run('PRAGMA journal_mode = MEMORY;');

          const stream = fs.createReadStream(filePath).pipe(csv());

          for await (const row of stream) {
            const packet = {
              timestamp: row.timestamp || row.Timestamp || row.time || row.Date || new Date().toISOString(),
              sourceIp: row.sourceIp || row.Source || row.src || row.src_ip || row.sourceIP || "0.0.0.0",
              destinationIp: row.destinationIp || row.Destination || row.dst || row.dst_ip || row.destinationIP || "0.0.0.0",
              userId: row.userId || row.user || row.username || row.account || "system",
              resource: row.resource || row.uri || row.url || row.path || "N/A",
              category: row.category || row.Label || row.attack || row.event || "Unclassified"
            };

            const analysis = analyzePacket(packet);
            buffer.push([
              packet.timestamp,
              packet.sourceIp,
              packet.destinationIp,
              packet.userId,
              packet.resource,
              analysis.category,
              analysis.riskLevel,
              analysis.action,
              analysis.threatScore,
              JSON.stringify(row)
            ]);

            if (buffer.length >= SUPER_BULK_SIZE) {
              const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
              const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
              const params = buffer.flat();

              await new Promise((resolve, reject) => {
                db.run(sql, params, (err) => err ? reject(err) : resolve());
              });

              count += buffer.length;
              buffer = [];
            }
          }

          if (buffer.length > 0) {
            const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
            const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
            const params = buffer.flat();
            await new Promise((resolve, reject) => db.run(sql, params, (err) => err ? reject(err) : resolve()));
            count += buffer.length;
          }

          console.log(`⚡ Signals synchronized for dataset ${datasetId}: ${count} total incidents.`);
        } catch (streamErr) {
          console.error("❌ Background Incident Indexing Error:", streamErr);
        } finally {
          db.run('PRAGMA synchronous = NORMAL;');
          db.run('PRAGMA journal_mode = WAL;');
        }
      });

      // Return clean response with both validation and profiling data
      return res.json({
        success: true,
        ...validation,
        targetColumn,
        profile,
        uploadedBy
      });

    } catch (err) {
      console.error("❌ Ingestion Pipeline Error:", err);
      return res.status(500).json({
        isValid: false,
        status: "ERROR",
        errors: [{ code: "INGESTION_ERROR", message: "Internal dataset processing error." }],
        warnings: [],
        checks: {}
      });
    }
  });
});

app.get("/api/datasets", (req, res) => {
  const sql = `
    SELECT dataset_id, filename, file_size, row_count, column_count, column_names, 
           validation_status, validation_details, target_column, profile_data, uploaded_by, created_at 
    FROM datasets 
    ORDER BY created_at DESC
  `;
  db.all(sql, [], (err, rows) => {
    if (err) {
      console.error("❌ Error fetching datasets:", err);
      return res.status(500).json({ error: "Failed to retrieve datasets" });
    }

    const datasets = (rows || []).map(row => {
      let columns = [];
      let validationDetails = {};
      let profile = null;
      try { columns = JSON.parse(row.column_names || "[]"); } catch (e) {}
      try { validationDetails = JSON.parse(row.validation_details || "{}"); } catch (e) {}
      try { if (row.profile_data) profile = JSON.parse(row.profile_data); } catch (e) {}

      return {
        datasetId: row.dataset_id,
        filename: row.filename,
        fileSize: row.file_size,
        rowCount: row.row_count,
        columnCount: row.column_count,
        columns,
        validationStatus: row.validation_status,
        validationDetails,
        targetColumn: row.target_column || profile?.targetAnalysis?.targetColumn || null,
        profile,
        uploadedBy: row.uploaded_by,
        createdAt: row.created_at
      };
    });

    res.json(datasets);
  });
});

app.get("/api/datasets/:id", (req, res) => {
  const { id } = req.params;
  const sql = `
    SELECT dataset_id, filename, file_size, row_count, column_count, column_names, 
           validation_status, validation_details, target_column, profile_data, uploaded_by, created_at 
    FROM datasets 
    WHERE dataset_id = ?
  `;
  db.get(sql, [id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: "Database error retrieving dataset" });
    }
    if (!row) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    let columns = [];
    let validationDetails = {};
    let profile = null;
    try { columns = JSON.parse(row.column_names || "[]"); } catch (e) {}
    try { validationDetails = JSON.parse(row.validation_details || "{}"); } catch (e) {}
    try { if (row.profile_data) profile = JSON.parse(row.profile_data); } catch (e) {}

    res.json({
      datasetId: row.dataset_id,
      filename: row.filename,
      fileSize: row.file_size,
      rowCount: row.row_count,
      columnCount: row.column_count,
      columns,
      validationStatus: row.validation_status,
      validationDetails,
      targetColumn: row.target_column || profile?.targetAnalysis?.targetColumn || null,
      profile,
      uploadedBy: row.uploaded_by,
      createdAt: row.created_at
    });
  });
});

// --- MODULE 2: DATASET PROFILING ENDPOINTS ---

app.get("/api/datasets/:id/profile", (req, res) => {
  const { id } = req.params;
  const targetOverride = req.query.target;

  const sql = `SELECT * FROM datasets WHERE dataset_id = ?`;
  db.get(sql, [id], (err, row) => {
    if (err) return res.status(500).json({ error: "Database error retrieving dataset" });
    if (!row) return res.status(404).json({ error: "Dataset not found" });

    const filePath = path.join(archiveDir, row.storage_path);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Dataset source archive file not found" });
    }

    try {
      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = targetOverride !== undefined ? targetOverride : row.target_column;
      const profile = profileDataset(fileBuffer, { targetColumn: targetCol });

      res.json({
        datasetId: row.dataset_id,
        filename: row.filename,
        targetColumn: profile.targetAnalysis?.targetColumn || null,
        profile
      });
    } catch (profileErr) {
      console.error("Profiling computation error:", profileErr);
      res.status(500).json({ error: "Failed to compute dataset profile" });
    }
  });
});

app.post("/api/datasets/:id/target", (req, res) => {
  const { id } = req.params;
  const { targetColumn } = req.body;

  const sql = `SELECT * FROM datasets WHERE dataset_id = ?`;
  db.get(sql, [id], async (err, row) => {
    if (err) return res.status(500).json({ error: "Database error retrieving dataset" });
    if (!row) return res.status(404).json({ error: "Dataset not found" });

    const filePath = path.join(archiveDir, row.storage_path);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Dataset source archive file not found" });
    }

    try {
      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = targetColumn === "none" || targetColumn === "" ? null : targetColumn;
      const profile = profileDataset(fileBuffer, { targetColumn: targetCol });
      const actualTarget = profile.targetAnalysis?.targetColumn || null;
      const profileDataJson = JSON.stringify(profile);

      await new Promise((resolve, reject) => {
        db.run(
          `UPDATE datasets SET target_column = ?, profile_data = ? WHERE dataset_id = ?`,
          [actualTarget, profileDataJson, id],
          (updateErr) => updateErr ? reject(updateErr) : resolve()
        );
      });

      console.log(`🎯 Target Column Configured for ${row.dataset_id}: ${actualTarget || "None"}`);

      res.json({
        success: true,
        datasetId: id,
        targetColumn: actualTarget,
        profile
      });
    } catch (profileErr) {
      console.error("Target update error:", profileErr);
      res.status(500).json({ error: "Failed to update target column" });
    }
  });
});

// --- MODULE 3: MACHINE LEARNING PREPROCESSING PIPELINE ENDPOINTS ---

// 1. Run Leakage-Free Preprocessing (Train/Test Split + Fit Train + Transform Train & Test)
app.post("/api/datasets/:id/preprocess", (req, res) => {
  const { id } = req.params;
  const {
    targetColumn,
    testSize = 0.2,
    randomSeed = 42,
    scalerType = "StandardScaler",
    imputerStrategy = "median",
    dropIdentifiers = true,
    extractTimestampFeatures = true,
    maxCategoricalCardinality = 50
  } = req.body || {};

  const sql = `SELECT * FROM datasets WHERE dataset_id = ?`;
  db.get(sql, [id], (err, row) => {
    if (err) return res.status(500).json({ error: "Database error retrieving dataset" });
    if (!row) return res.status(404).json({ error: "Dataset not found" });

    const filePath = path.join(archiveDir, row.storage_path);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Dataset source archive file not found" });
    }

    try {
      const fileBuffer = fs.readFileSync(filePath);
      const targetCol = targetColumn !== undefined 
        ? (targetColumn === "none" || targetColumn === "" ? null : targetColumn)
        : row.target_column;

      // 1. Zero-Leakage Train/Test Split
      const splitResult = trainTestSplit(fileBuffer, {
        testSize: Number(testSize) || 0.2,
        randomSeed: Number(randomSeed) || 42,
        targetColumn: targetCol
      });

      const { trainRows, testRows, splitStats } = splitResult;

      // 2. Initialize and Fit Pipeline Strictly on Training Partition
      const pipeline = new MLPreprocessingPipeline({
        scalerType,
        imputerStrategy,
        dropIdentifiers,
        extractTimestampFeatures,
        maxCategoricalCardinality
      });

      pipeline.fit(trainRows, targetCol);

      // 3. Transform Training and Testing Partitions
      const trainTransform = pipeline.transform(trainRows);
      const testTransform = pipeline.transform(testRows);

      // 4. Generate Serialized Pipeline State and Sklearn Export Spec
      const serializedPipeline = pipeline.serialize();
      const pythonSklearnSpec = pipeline.exportPythonSklearnSpec();

      const responsePayload = {
        success: true,
        datasetId: id,
        targetColumn: targetCol,
        splitStats,
        featureSchema: pipeline.featureSchema,
        featureMetadata: pipeline.featureMetadata,
        targetEncoding: pipeline.targetEncoding,
        config: pipeline.config,
        shapes: {
          trainRowsCount: trainTransform.rowCount,
          testRowsCount: testTransform.rowCount,
          featureDimension: pipeline.featureSchema.length,
          X_train_shape: [trainTransform.rowCount, pipeline.featureSchema.length],
          X_test_shape: [testTransform.rowCount, pipeline.featureSchema.length]
        },
        sampleTransformed: {
          featureNames: pipeline.featureSchema,
          X_train_preview: trainTransform.X.slice(0, 3),
          y_train_preview: trainTransform.y ? trainTransform.y.slice(0, 3) : null,
          X_test_preview: testTransform.X.slice(0, 3),
          y_test_preview: testTransform.y ? testTransform.y.slice(0, 3) : null
        },
        pythonSklearnSpec,
        serializedPipeline
      };

      res.json(responsePayload);
    } catch (preprocessErr) {
      console.error("Preprocessing computation error:", preprocessErr);
      res.status(500).json({ error: `Preprocessing failed: ${preprocessErr.message}` });
    }
  });
});

// 2. Save Fitted Preprocessing Pipeline Artifact
app.post("/api/datasets/:id/pipeline/save", (req, res) => {
  const { id } = req.params;
  const {
    pipelineId = `pipe_${Date.now().toString(36)}`,
    targetColumn,
    config,
    featureSchema,
    featureMetadata,
    serializedPipeline,
    trainShape,
    testShape
  } = req.body || {};

  if (!serializedPipeline) {
    return res.status(400).json({ error: "Missing serialized pipeline data" });
  }

  const insertSql = `
    INSERT OR REPLACE INTO preprocessing_pipelines (
      pipeline_id, dataset_id, target_column, config, feature_schema, 
      feature_metadata, serialized_pipeline, train_shape, test_shape, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `;

  db.run(insertSql, [
    pipelineId,
    id,
    targetColumn || null,
    JSON.stringify(config || {}),
    JSON.stringify(featureSchema || []),
    JSON.stringify(featureMetadata || {}),
    JSON.stringify(serializedPipeline),
    JSON.stringify(trainShape || []),
    JSON.stringify(testShape || [])
  ], (err) => {
    if (err) {
      console.error("Failed to save pipeline:", err);
      return res.status(500).json({ error: "Failed to persist preprocessing pipeline" });
    }

    console.log(`💾 Preprocessing Pipeline Saved: ${pipelineId} for dataset ${id}`);
    res.json({
      success: true,
      pipelineId,
      datasetId: id,
      message: "Preprocessing pipeline successfully serialized and saved."
    });
  });
});

// 3. Retrieve Saved Preprocessing Pipeline Artifact
app.get("/api/datasets/:id/pipeline", (req, res) => {
  const { id } = req.params;
  const sql = `
    SELECT * FROM preprocessing_pipelines 
    WHERE dataset_id = ? 
    ORDER BY created_at DESC 
    LIMIT 1
  `;

  db.get(sql, [id], (err, row) => {
    if (err) return res.status(500).json({ error: "Database error retrieving pipeline" });
    if (!row) return res.status(404).json({ error: "No saved preprocessing pipeline found for this dataset" });

    let config = {};
    let featureSchema = [];
    let featureMetadata = {};
    let serializedPipeline = null;
    let trainShape = [];
    let testShape = [];

    try { config = JSON.parse(row.config || "{}"); } catch (e) {}
    try { featureSchema = JSON.parse(row.feature_schema || "[]"); } catch (e) {}
    try { featureMetadata = JSON.parse(row.feature_metadata || "{}"); } catch (e) {}
    try { serializedPipeline = JSON.parse(row.serialized_pipeline || "{}"); } catch (e) {}
    try { trainShape = JSON.parse(row.train_shape || "[]"); } catch (e) {}
    try { testShape = JSON.parse(row.test_shape || "[]"); } catch (e) {}

    res.json({
      pipelineId: row.pipeline_id,
      datasetId: row.dataset_id,
      targetColumn: row.target_column,
      config,
      featureSchema,
      featureMetadata,
      trainShape,
      testShape,
      serializedPipeline,
      createdAt: row.created_at
    });
  });
});

// 4. Live Inference Transformation Endpoint (Transform new raw input using saved pipeline)
app.post("/api/datasets/:id/pipeline/transform", (req, res) => {
  const { id } = req.params;
  const { samples, pipelineState } = req.body || {};

  if (!samples) {
    return res.status(400).json({ error: "No sample records provided for transformation" });
  }

  const runTransformation = (pipelineData) => {
    try {
      const pipeline = MLPreprocessingPipeline.deserialize(pipelineData);
      const transformed = pipeline.transform(samples);

      res.json({
        success: true,
        datasetId: id,
        featureCount: pipeline.featureSchema.length,
        featureNames: pipeline.featureSchema,
        rowCount: transformed.rowCount,
        X: transformed.X,
        y: transformed.y,
        targetEncoding: pipeline.targetEncoding
      });
    } catch (transformErr) {
      console.error("Live inference transformation error:", transformErr);
      res.status(500).json({ error: `Transformation failed: ${transformErr.message}` });
    }
  };

  if (pipelineState) {
    return runTransformation(pipelineState);
  }

  // Fetch saved pipeline from SQLite
  const sql = `SELECT serialized_pipeline FROM preprocessing_pipelines WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1`;
  db.get(sql, [id], (err, row) => {
    if (err) return res.status(500).json({ error: "Database error retrieving pipeline" });
    if (!row) return res.status(404).json({ error: "No saved preprocessing pipeline found. Please preprocess and save the pipeline first." });

    try {
      const parsedPipeline = JSON.parse(row.serialized_pipeline);
      runTransformation(parsedPipeline);
    } catch (parseErr) {
      res.status(500).json({ error: "Corrupted pipeline state in database" });
    }
  });
});

=======
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
// --- CORE SOC ENDPOINTS ---

app.post("/api/ingest",(req, res) => {
  const { data } = req.body;
  if (!Array.isArray(data)) return res.status(400).json({ error: "Invalid signal format" });

  const stmt = db.prepare(`INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  data.forEach((packet) => {
    const analysis = analyzePacket(packet);
    stmt.run(
      packet.timestamp || new Date().toISOString(),
      packet.sourceIp || "0.0.0.0",
      packet.destinationIp || "0.0.0.0",
      packet.userId || "system",
      packet.resource || "N/A",
      analysis.category,
      analysis.riskLevel,
      analysis.action,
      analysis.threatScore,
      packet.raw_data || JSON.stringify(packet)
    );
  });

  stmt.finalize();
  res.json({ message: "Signal uplink successful", count: data.length });
});

app.post("/api/upload",(req, res) => {
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      console.error("❌ Multer Error:", err);
      return res.status(400).json({ error: `Upload Protocol Error: ${err.message}` });
    } else if (err) {
      console.error("❌ Unknown Upload Error:", err);
      return res.status(500).json({ error: "Forensic Uplink Interrupted" });
    }

    if (!req.file) return res.status(400).json({ error: "No telemetry packet provided" });

    const filePath = req.file.path;
    console.log(`📡 Forensic Uplink Received: ${req.file.originalname}`);

    res.json({
      message: "Forensic uplink initiated. Processing in SOC background.",
      filename: req.file.filename,
      status: "processing"
    });

    // Quantum-Stream Bulk Ingestion Task (Extreme Hybrid)
    setImmediate(async () => {
      let count = 0;
      const SUPER_BULK_SIZE = 1000;
      let buffer = [];

      try {
        // Option B: Enable Turbo Mode
        db.run('PRAGMA synchronous = OFF;');
        db.run('PRAGMA journal_mode = MEMORY;');

        const stream = fs.createReadStream(filePath).pipe(csv());

        for await (const packet of stream) {
          const analysis = analyzePacket(packet);
          buffer.push([
            packet.timestamp || new Date().toISOString(),
            packet.sourceIp || "0.0.0.0",
            packet.destinationIp || "0.0.0.0",
            packet.userId || "system",
            packet.resource || "N/A",
            analysis.category,
            analysis.riskLevel,
            analysis.action,
            analysis.threatScore,
            JSON.stringify(packet)
          ]);

          if (buffer.length >= SUPER_BULK_SIZE) {
            const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
            const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
            const params = buffer.flat();

            await new Promise((resolve, reject) => {
              db.run(sql, params, (err) => err ? reject(err) : resolve());
            });

            count += buffer.length;
            buffer = [];

            if (count % 10000 === 0) {
              console.log(`⚡ Quantum Ingest: ${count} signals synchronized...`);
              await new Promise(resolve => setTimeout(resolve, 20)); // Minimal yield for UI
            }
          }
        }

        if (buffer.length > 0) {
          const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
          const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
          const params = buffer.flat();
          await new Promise((resolve, reject) => db.run(sql, params, (err) => err ? reject(err) : resolve()));
          count += buffer.length;
        }

        console.log(`✅ Quantum Ingest Complete: ${count} signals total.`);
      } catch (err) {
        console.error("❌ Quantum Ingest Error:", err);
      } finally {
        // Reset to Safe Mode
        db.run('PRAGMA synchronous = NORMAL;');
        db.run('PRAGMA journal_mode = WAL;');
      }
    });
  });
});

app.get("/api/archive",(req, res) => {
  const archivePath = path.join(process.cwd(), "archive");
  if (!fs.existsSync(archivePath)) {
    return res.json([]);
  }

  const files = fs.readdirSync(archivePath)
    .filter(file => file.endsWith(".csv"))
    .map(file => {
      const stats = fs.statSync(path.join(archivePath, file));
      return {
        name: file,
        size: (stats.size / (1024 * 1024)).toFixed(2) + " MB",
        modified: stats.mtime
      };
    });

  res.json(files);
});

app.post("/api/archive/ingest",(req, res) => {
  const { filename } = req.body;
  const filePath = path.join(process.cwd(), "archive", filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "Archive file not found" });
  }

  // Quantum-Stream Bulk Ingestion for Archives
  (async () => {
    let count = 0;
    const SUPER_BULK_SIZE = 1000;
    let buffer = [];

    try {
      db.run('PRAGMA synchronous = OFF;');
      db.run('PRAGMA journal_mode = MEMORY;');

      const stream = fs.createReadStream(filePath).pipe(csv());
      for await (const row of stream) {
        const packet = {
          timestamp: row.timestamp || row.Timestamp || new Date().toISOString(),
          sourceIp: row.sourceIp || row.Source || row.src || "0.0.0.0",
          destinationIp: row.destinationIp || row.Destination || row.dst || "0.0.0.0",
          userId: row.userId || "system",
          resource: row.resource || "N/A",
          category: row.category || row.Label || "Unclassified"
        };
        const analysis = analyzePacket(packet);

        buffer.push([
          packet.timestamp,
          packet.sourceIp,
          packet.destinationIp,
          packet.userId,
          packet.resource,
          analysis.category,
          analysis.riskLevel,
          analysis.action,
          analysis.threatScore,
          JSON.stringify(row)
        ]);

        if (buffer.length >= SUPER_BULK_SIZE) {
          const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
          const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
          const params = buffer.flat();

          await new Promise((resolve, reject) => {
            db.run(sql, params, (err) => err ? reject(err) : resolve());
          });

          count += buffer.length;
          buffer = [];
          if (count % 10000 === 0) {
            console.log(`⚡ Quantum Archive Sync: ${count} signals indexed...`);
            await new Promise(resolve => setTimeout(resolve, 20));
          }
        }
      }

      if (buffer.length > 0) {
        const placeholders = buffer.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
        const sql = `INSERT INTO incidents (timestamp, sourceIp, destinationIp, userId, resource, category, riskLevel, action, threatScore, raw_data) VALUES ${placeholders}`;
        const params = buffer.flat();
        await new Promise((resolve, reject) => db.run(sql, params, (err) => err ? reject(err) : resolve()));
        count += buffer.length;
      }

      console.log(`✅ Quantum Archive Complete: ${count} signals total.`);
      res.json({ message: `Archive ${filename} ingested successfully`, count });
    } catch (err) {
      console.error("❌ Quantum Archive Error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Forensic stream failure" });
    } finally {
      db.run('PRAGMA synchronous = NORMAL;');
      db.run('PRAGMA journal_mode = WAL;');
    }
  })();
});

app.get("/api/dashboard",async (req, res) => {
  console.log("📊 Dashboard Request Received...");
  try {
    // Perform high-speed SQL aggregations
    console.log("--- Executing SQL Aggregations ---");
    const totalLogs = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents", (err, row) => resolve(row?.count || 0)));
    console.log(`--- Total Logs: ${totalLogs} ---`);

    const suspiciousEvents = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents WHERE riskLevel != 'Low'", (err, row) => resolve(row?.count || 0)));
    const activeIncidents = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents WHERE riskLevel = 'High'", (err, row) => resolve(row?.count || 0)));

    const categoryData = await new Promise((resolve) => {
      db.all("SELECT category as name, COUNT(*) as value FROM incidents GROUP BY category ORDER BY value DESC LIMIT 10", (err, rows) => resolve(rows || []));
    });

    const timeData = await new Promise((resolve) => {
      db.all(`SELECT strftime('%H:00', timestamp) as name, COUNT(*) as value FROM incidents GROUP BY name ORDER BY name ASC LIMIT 24`, (err, rows) => resolve(rows || []));
    });

    const recentAlerts = await new Promise((resolve) => {
      db.all("SELECT * FROM incidents WHERE riskLevel = 'High' ORDER BY id DESC LIMIT 5", (err, rows) => resolve(rows || []));
    });

    console.log("✅ Dashboard Data Synthesized.");
    res.json({
      totalLogs,
      suspiciousEvents,
      activeIncidents,
      riskLevel: suspiciousEvents > (totalLogs * 0.3) ? "High" : "Low",
      lineChartData: timeData,
      barChartData: categoryData.map(c => ({
        name: c.name.length > 15 ? c.name.substring(0, 12) + '...' : c.name,
        value: c.value
      })),
      recentAlerts
    });
  } catch (err) {
    console.error("❌ Dashboard Optimization Error:", err);
    res.status(500).json({ error: "Intelligence Engine Timeout" });
  }
});

app.get("/api/incidents",(req, res) => {
  db.all("SELECT * FROM incidents ORDER BY id DESC LIMIT 100", [], (err, rows) => {
    if (err) return res.sendStatus(500);
    res.json(rows);
  });
});

app.get("/api/notifications",(req, res) => {
  db.all("SELECT * FROM incidents WHERE riskLevel = 'High' ORDER BY id DESC LIMIT 5", [], (err, rows) => {
    if (err) return res.sendStatus(500);
    const notifications = rows.map(r => ({
      id: r.id,
      title: `Critical Alert: ${r.action}`,
      timestamp: new Date(r.timestamp).toLocaleTimeString(),
      riskLevel: "High"
    }));
    res.json(notifications);
  });
});

app.get("/api/timeline",(req, res) => {
  db.all("SELECT id, timestamp, action as title, category as description, riskLevel as status FROM incidents ORDER BY id DESC LIMIT 20", [], (err, rows) => {
    if (err) return res.sendStatus(500);
    res.json(rows);
  });
});

import { getKnowledgeForIncident } from "./knowledge_base.js";

app.post("/api/chat",(req, res) => {
  const { message } = req.body;
  db.all("SELECT * FROM incidents ORDER BY id DESC LIMIT 200", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "DB error" });

    const total = rows.length;
    const high = rows.filter(r => r.riskLevel === "High").length;
    const categories = {};
    rows.forEach(r => { categories[r.category] = (categories[r.category] || 0) + 1; });
    const topCategory = Object.entries(categories).sort((a, b) => b[1] - a[1])[0];
    const knowledge = topCategory ? getKnowledgeForIncident(topCategory[0], "") : null;

    const sourceIps = {};
    rows.forEach(r => { if (r.sourceIp) sourceIps[r.sourceIp] = (sourceIps[r.sourceIp] || 0) + 1; });
    const topIp = Object.entries(sourceIps).sort((a, b) => b[1] - a[1])[0];

    const avgThreat = total > 0 ? (rows.reduce((s, r) => s + parseFloat(r.threatScore || 0), 0) / total).toFixed(1) : 0;

    const lowerMsg = message.toLowerCase();
    let response = "";

    if (lowerMsg.includes("summar") || lowerMsg.includes("overview") || lowerMsg.includes("status")) {
      response = `📊 INVESTIGATION SUMMARY\n\n` +
        `Total Signals: ${total} | High Risk: ${high} | Avg Threat: ${avgThreat}/100\n\n` +
        `🔍 PRIMARY PATTERN: ${topCategory ? topCategory[0] : "None"}\n` +
        `🛡️ TECHNIQUE: ${knowledge ? knowledge.technique : "Generic Pattern"}\n` +
        `📝 DESCRIPTION: ${knowledge ? knowledge.description : "Continuous monitoring recommended."}\n\n` +
        `💡 MITIGATION STEPS:\n` +
        (knowledge ? knowledge.mitigation.map(m => `• ${m}`).join("\n") : "• Maintain standard SOC posture.\n• Review logs for anomalies.") +
        `\n\nRecommendation: ${high > 5 ? "⚠️ Escalate to Tier-2 SOC immediately." : "✅ Risk posture is stable."}`;
    } else if (lowerMsg.includes("high") || lowerMsg.includes("critical")) {
      const highEvents = rows.filter(r => r.riskLevel === "High").slice(0, 5);
      response = `🔴 HIGH RISK EVENTS (${high} total)\n\n` + (highEvents.length > 0
        ? highEvents.map(e => `• [${e.category}] ${e.sourceIp} → ${e.destinationIp} | Score: ${e.threatScore} | ${e.action}`).join("\n")
        : "No high risk events detected.");
    } else if (lowerMsg.includes("recommend") || lowerMsg.includes("action") || lowerMsg.includes("mitigat")) {
      response = `🛡️ SOC MITIGATION PLAYBOOK\n\n` +
        `Based on current buffer (${topCategory ? topCategory[0] : "N/A"}): \n\n` +
        (knowledge ? knowledge.mitigation.map(m => `✅ ${m}`).join("\n") : "• Review top source IP: " + (topIp ? topIp[0] : "N/A") + "\n• Perform baseline audit.") +
        `\n\n• Primary Actor: ${topIp ? topIp[0] : "Internal/Unknown"}\n• Recommended Action: ${high > 5 ? "Activate Incident Response" : "Log & Monitor"}`;
    } else {
      response = `🤖 ForensiAI Neural Analyst\n\nBuffer Status: ${total} signals indexed | ${high} high-risk\n\nTry asking: "Summarize the findings", "What are the mitigation steps?", or "Show high risk events".`;
    }

    res.json({ response });
  });
});

app.get("/api/report",async (req, res) => {
  console.log("📄 Generating Forensic Integrity Report...");
  try {
    const total = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents", (err, row) => resolve(Number(row?.count || 0))));
    const high = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents WHERE riskLevel = 'High'", (err, row) => resolve(Number(row?.count || 0))));
    const medium = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents WHERE riskLevel = 'Medium'", (err, row) => resolve(Number(row?.count || 0))));
    const low = await new Promise((resolve) => db.get("SELECT COUNT(*) as count FROM incidents WHERE riskLevel = 'Low'", (err, row) => resolve(Number(row?.count || 0))));

    console.log(`📊 Report Stats: Total=${total}, High=${high}`);

    const categoryBreakdown = await new Promise((resolve) => {
      db.all("SELECT category as name, COUNT(*) as count FROM incidents GROUP BY category ORDER BY count DESC", (err, rows) => resolve(rows || []));
    });

    const topIps = await new Promise((resolve) => {
      db.all("SELECT sourceIp as ip, COUNT(*) as count FROM incidents WHERE sourceIp IS NOT NULL GROUP BY sourceIp ORDER BY count DESC LIMIT 10", (err, rows) => resolve(rows || []));
    });

    const avgScoreResult = await new Promise((resolve) => db.get("SELECT AVG(threatScore) as avg FROM incidents", (err, row) => resolve(row?.avg)));
    const avgScore = avgScoreResult ? Number(avgScoreResult).toFixed(1) : "0.0";

    const recentHighRisk = await new Promise((resolve) => {
      db.all("SELECT sourceIp, destinationIp, category, action, threatScore, timestamp FROM incidents WHERE riskLevel = 'High' ORDER BY id DESC LIMIT 5", (err, rows) => resolve(rows || []));
    });

    const riskScore = high > (total * 0.3) ? "Critical" : high > (total * 0.1) ? "High" : total > 0 ? "Stable" : "No Data";

    console.log("✅ Report Synthesis Complete.");
    res.json({
      summary: "ForensiAI Network Integrity Report",
      generationTime: new Date().toISOString(),
      incidents: total,
      high, medium, low,
      avgThreatScore: avgScore,
      riskScore,
      categoryBreakdown,
      topSourceIps: topIps,
      recentHighRisk
    });
  } catch (err) {
    console.error("❌ Reporting Optimization Error:", err);
    res.status(500).json({ error: "Reporting Engine Failure" });
  }
});

const server = app.listen(PORT, () => {
  console.log(`SOC ENGINE ACTIVE ON PORT ${PORT}`);
});

// Hardened connection settings for large forensic uplinks
server.timeout = 600000; // 10 minutes
server.keepAliveTimeout = 610000;
server.headersTimeout = 620000;