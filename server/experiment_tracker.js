import express from 'express';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Initialize SQLite Database
const dbPath = path.resolve(__dirname, 'experiments.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening SQLite database:', err.message);
    } else {
        console.log('Connected to the SQLite database at', dbPath);

        // Create Experiments Table if it doesn't exist
        db.run(`CREATE TABLE IF NOT EXISTS experiments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            target_variable TEXT NOT NULL,
            best_model TEXT,
            model_type TEXT,
            metrics_json TEXT,
            metadata_json TEXT,
            explanation_json TEXT
        )`);
    }
});

/**
 * @route POST /
 * @desc Save a unified AutoML tournament run and its overarching metadata
 */
router.post('/', (req, res) => {
    const { targetVariable, bestModel, modelType, metrics, metadata, explanation } = req.body;

    if (!targetVariable) {
        return res.status(400).json({ error: 'targetVariable is required' });
    }

    const sql = `INSERT INTO experiments (target_variable, best_model, model_type, metrics_json, metadata_json, explanation_json) VALUES (?, ?, ?, ?, ?, ?)`;
    const params = [
        targetVariable,
        bestModel || null,
        modelType || null,
        JSON.stringify(metrics || {}),
        JSON.stringify(metadata || {}),
        JSON.stringify(explanation || {})
    ];

    db.run(sql, params, function (err) {
        if (err) {
            console.error('Error inserting experiment:', err.message);
            return res.status(500).json({ error: 'Failed to save experiment' });
        }
        res.status(201).json({ id: this.lastID, message: 'Experiment saved successfully' });
    });
});

/**
 * @route GET /
 * @desc Retrieve all historical AutoML runs, ordered by newest first
 */
router.get('/', (req, res) => {
    const sql = `SELECT * FROM experiments ORDER BY timestamp DESC`;

    db.all(sql, [], (err, rows) => {
        if (err) {
            console.error('Error retrieving experiments:', err.message);
            return res.status(500).json({ error: 'Failed to retrieve experiments' });
        }
        res.json({
            count: rows.length,
            experiments: rows.map(row => ({
                ...row,
                metrics_json: JSON.parse(row.metrics_json),
                metadata_json: JSON.parse(row.metadata_json),
                explanation_json: JSON.parse(row.explanation_json)
            }))
        });
    });
});

export default router;
