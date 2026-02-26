import * as ss from 'simple-statistics';
import automl from './automl';

/**
 * Trains multiple models using AutoML
 */
export const trainModel = (data, features, target) => {
    try {
        if (features.length === 0 || !target) return null;

        // Prepare Dataset matrix
        const X = data.map(row => features.map(f => Number(row[f])));
        const y = data.map(row => row[target]); // Keep original types for auto-detect

        const evaluation = automl.runProtocol(X, y, features);

        if (!evaluation) {
            console.warn("AutoML dataset validation failed.");
            return null;
        }

        return {
            type: evaluation.type,
            target,
            bestModelName: evaluation.bestModelName,
            metric: evaluation.metric,
            secondaryMetric: evaluation.secondaryMetric,
            comparison: evaluation.comparison,
            featureImportance: evaluation.featureImportance
        };
    } catch (e) {
        console.warn("AutoML training failed in browser", e);
        return null;
    }
};

/**
 * Identifies Anomalies using Z-Score (proxy for Isolation Forest to run fast in-browser)
 */
export const detectAnomalies = (data, numericColumns) => {
    const anomalies = [];
    const threshold = 3; // Z-score > 3 is an anomaly

    numericColumns.forEach(col => {
        const values = data.map(row => Number(row[col]));
        if (values.length === 0) return;

        const mean = ss.mean(values);
        const stdDev = values.length > 1 ? ss.standardDeviation(values) : 0;

        if (stdDev === 0) return;

        data.forEach((row, idx) => {
            const val = Number(row[col]);
            const zScore = Math.abs((val - mean) / stdDev);
            if (zScore > threshold) {
                anomalies.push({
                    row: idx,
                    feature: col,
                    value: val,
                    zScore
                });
            }
        });
    });

    // Deduplicate by row
    const uniqueAnomalies = [];
    const seenRows = new Set();

    anomalies.sort((a, b) => b.zScore - a.zScore).forEach(a => {
        if (!seenRows.has(a.row)) {
            uniqueAnomalies.push(a);
            seenRows.add(a.row);
        }
    });

    return uniqueAnomalies.slice(0, 100); // cap at 100 anomalies
};
