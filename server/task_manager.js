import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import edaEngine from './edaEngine.js';
import preprocessingEngine from './preprocessingEngine.js';

const router = express.Router();

// In-Memory Task Store (Redis Proxy)
// Structure: { [taskId]: { status: 'pending'|'processing'|'completed'|'failed', progress: number, result: any, error: string } }
const tasks = new Map();

/**
 * Worker Function: Executes the heavy synchronous engine mathematically in a child-like promise
 * to prevent complete blockage of the Express Event Loop as much as possible, 
 * simulating a Celery Background Task.
 */
const runBackgroundTask = async (taskId, type, payload) => {
    try {
        tasks.set(taskId, { status: 'processing', progress: 10, result: null, error: null });

        // Simulate asynchronous yielding to event loop
        await new Promise(resolve => setTimeout(resolve, 50));

        let result;
        if (type === 'eda') {
            tasks.set(taskId, { ...tasks.get(taskId), progress: 30 });
            result = edaEngine.run_eda(payload.dataset, payload.config);
        } else if (type === 'preprocess') {
            tasks.set(taskId, { ...tasks.get(taskId), progress: 30 });
            result = preprocessingEngine.run_pipeline(payload.dataset, payload.config);
        } else {
            throw new Error(`Unknown task type: ${type}`);
        }

        // Simulate finishing processing
        tasks.set(taskId, { status: 'completed', progress: 100, result, error: null });

    } catch (err) {
        console.error(`Task ${taskId} Failed:`, err);
        tasks.set(taskId, { status: 'failed', progress: 0, result: null, error: err.message });
    }
};

/**
 * @route POST /api/analysis/start
 * @desc Spawns a background task and immediately returns 202 Accepted with a task_id
 */
router.post('/start', (req, res) => {
    const { type, payload } = req.body;

    if (!type || !payload || !payload.dataset) {
        return res.status(400).json({ error: 'Missing critical task payload parameters (type, dataset).' });
    }

    const taskId = uuidv4();

    // Initialize task
    tasks.set(taskId, { status: 'pending', progress: 0, result: null, error: null });

    // Spawn non-blocking background logic immediately (fire and forget)
    setTimeout(() => {
        runBackgroundTask(taskId, type, payload);
    }, 0);

    // Return reference ID instantly to Client
    return res.status(202).json({
        message: 'Task accepted for processing',
        task_id: taskId,
        status: 'pending'
    });
});

/**
 * @route GET /api/status/:task_id
 * @desc Polls the current progression of a specific task
 */
router.get('/status/:task_id', (req, res) => {
    const { task_id } = req.params;

    if (!tasks.has(task_id)) {
        return res.status(404).json({ error: 'Task not found' });
    }

    const taskInfo = tasks.get(task_id);
    return res.json({
        task_id,
        status: taskInfo.status,
        progress: taskInfo.progress,
        error: taskInfo.error
    });
});

/**
 * @route GET /api/result/:task_id
 * @desc Fetches the final JSON payload of a completed task and cleans it from memory
 */
router.get('/result/:task_id', (req, res) => {
    const { task_id } = req.params;

    if (!tasks.has(task_id)) {
        return res.status(404).json({ error: 'Task not found or expired' });
    }

    const taskInfo = tasks.get(task_id);

    if (taskInfo.status !== 'completed') {
        return res.status(400).json({ error: 'Task is not yet completed', status: taskInfo.status });
    }

    // Capture result
    const finalResult = taskInfo.result;

    // Free Memory (Pop the task since it was delivered)
    tasks.delete(task_id);

    return res.json(finalResult);
});

export default router;
