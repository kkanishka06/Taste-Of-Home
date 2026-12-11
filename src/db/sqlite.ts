import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initMarketplaceSchema } from './marketplaceSchema';

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  initMlopsSchema(db);
  initMarketplaceSchema(db);
  return db;
}

export function initMlopsSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ml_experiments (
      experiment_id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ml_runs (
      run_id TEXT PRIMARY KEY,
      experiment_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      model_name TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      trigger_source TEXT NOT NULL,
      dataset_fingerprint TEXT NOT NULL,
      train_count INTEGER NOT NULL,
      test_count INTEGER NOT NULL,
      params_json TEXT NOT NULL,
      train_mae REAL NOT NULL,
      train_rmse REAL NOT NULL,
      train_r2 REAL NOT NULL,
      test_mae REAL NOT NULL,
      test_rmse REAL NOT NULL,
      test_r2 REAL NOT NULL,
      test_mape REAL NOT NULL,
      feature_importances_json TEXT NOT NULL,
      artifact_path TEXT NOT NULL,
      training_duration_ms INTEGER NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (experiment_id) REFERENCES ml_experiments(experiment_id)
    );

    CREATE TABLE IF NOT EXISTS ml_models (
      version_id TEXT PRIMARY KEY,
      model_name TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      run_id TEXT NOT NULL,
      experiment_id TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      dataset_fingerprint TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Candidate', 'Validated', 'Production', 'Rejected', 'Archived')),
      test_mae REAL NOT NULL,
      test_rmse REAL NOT NULL,
      test_r2 REAL NOT NULL,
      baseline_rmse REAL NOT NULL,
      artifact_path TEXT NOT NULL,
      decision_reason TEXT NOT NULL,
      promoted_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (model_name, version_number),
      FOREIGN KEY (run_id) REFERENCES ml_runs(run_id),
      FOREIGN KEY (experiment_id) REFERENCES ml_experiments(experiment_id)
    );

    CREATE TABLE IF NOT EXISTS ml_audit_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ml_prediction_logs (
      log_id TEXT PRIMARY KEY,
      model_version_id TEXT,
      model_algorithm TEXT,
      order_date TEXT,
      dish_id TEXT,
      cuisine TEXT,
      meal_slot TEXT,
      customer_segment TEXT,
      price REAL,
      chef_capacity INTEGER,
      rolling_7d_avg_demand REAL,
      is_festival INTEGER,
      predicted_quantity REAL,
      actual_demand REAL,
      latency_ms REAL NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('success', 'error')),
      error_message TEXT,
      input_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ml_drift_reports (
      report_id TEXT PRIMARY KEY,
      reference_source TEXT NOT NULL,
      current_source TEXT NOT NULL,
      reference_count INTEGER NOT NULL,
      current_count INTEGER NOT NULL,
      overall_status TEXT NOT NULL CHECK (overall_status IN ('no_drift', 'moderate_drift', 'drift_detected')),
      max_psi REAL NOT NULL,
      drifted_features_count INTEGER NOT NULL,
      retraining_recommended INTEGER NOT NULL,
      feature_reports_json TEXT NOT NULL,
      summary_note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ml_retraining_jobs (
      job_id TEXT PRIMARY KEY,
      trigger_type TEXT NOT NULL CHECK (trigger_type IN ('drift_threshold', 'new_labeled_data', 'scheduled', 'manual')),
      trigger_details_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('completed_promoted', 'completed_rejected', 'skipped_insufficient_data', 'failed')),
      new_records_count INTEGER NOT NULL,
      dataset_fingerprint TEXT NOT NULL,
      candidate_version_id TEXT,
      previous_production_version_id TEXT,
      champion_holdout_rmse REAL,
      challenger_holdout_rmse REAL,
      decision TEXT NOT NULL,
      decision_reason TEXT NOT NULL,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ml_runs_exp ON ml_runs(experiment_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ml_models_name_status ON ml_models(model_name, status);
    CREATE INDEX IF NOT EXISTS idx_ml_logs_created_status ON ml_prediction_logs(created_at, status);
    CREATE INDEX IF NOT EXISTS idx_ml_audit_created ON ml_audit_events(created_at);
    CREATE INDEX IF NOT EXISTS idx_ml_retrain_created ON ml_retraining_jobs(created_at);
  `);
}
