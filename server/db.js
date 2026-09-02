import sqlite3 from "sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, "forensiai.db");
const db = new sqlite3.Database(dbPath);

// Initialize tables
db.serialize(() => {
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      role TEXT DEFAULT 'Analyst'
    )
  `);

  // Incidents table (cached from CSV)
  db.run(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      timestamp TEXT,
      user TEXT,
      ipAddress TEXT,
      action TEXT,
      riskLevel TEXT,
      category TEXT,
      threatScore REAL
    )
  `);

  // Stats table (to keep historical dashboard snapshots)
  db.run(`
    CREATE TABLE IF NOT EXISTS dashboard_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      totalLogs INTEGER,
      suspiciousEvents INTEGER,
      riskLevel TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
<<<<<<< HEAD

  // Datasets table for Module 1 (Dataset Ingestion and Validation) & Module 2 (Dataset Profiling)
  db.run(`
    CREATE TABLE IF NOT EXISTS datasets (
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
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_dataset_created ON datasets(created_at)`);
  db.run(`ALTER TABLE datasets ADD COLUMN target_column TEXT`, () => {});
  db.run(`ALTER TABLE datasets ADD COLUMN profile_data TEXT`, () => {});
=======
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
});

export const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

export const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

export const get = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export default db;
