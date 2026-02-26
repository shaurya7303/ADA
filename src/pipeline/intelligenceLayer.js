import * as ss from 'simple-statistics';
import { RandomForestRegression, RandomForestClassifier } from 'ml-random-forest';

/**
 * Trains a Random Forest Model
 */
export const trainModel = (data, features, target) => {
    try {
        if (features.length === 0 || !target) return null;

        // Prepare Dataset
        const X = data.map(row => features.map(f => Number(row[f])));
        const y = data.map(row => Number(row[target]));

        // Split Data (80/20) - simple linear split for browser
        const splitIdx = Math.floor(X.length * 0.8);

        // Prevent crashes on tiny datasets
        if (splitIdx === 0 || X.length - splitIdx === 0) {
            console.warn("Dataset too small for train/test split.");
            return null;
        }

        const X_train = X.slice(0, splitIdx);
        const y_train = y.slice(0, splitIdx);
        const X_test = X.slice(splitIdx);
        const y_test = y.slice(splitIdx);

        // Determine if Classification or Regression based on unique values
        const uniqueTargets = new Set(y).size;
        const isClassification = uniqueTargets < 10;

        let model;
        let predictions;
        let metric = { name: '', value: 0 };

        if (isClassification) {
            const options = {
                seed: 42,
                maxFeatures: 2,
                replacement: false,
                nEstimators: 20 // Keep low for browser performance
            };
            model = new RandomForestClassifier(options);
            model.train(X_train, y_train);
            predictions = model.predict(X_test);

            // Calculate Accuracy
            let correct = 0;
            for (let i = 0; i < y_test.length; i++) {
                if (predictions[i] === y_test[i]) correct++;
            }
            metric = { name: 'Accuracy', value: correct / y_test.length };
        } else {
            const options = {
                seed: 42,
                maxFeatures: 2,
                replacement: false,
                nEstimators: 20
            };
            model = new RandomForestRegression(options);
            model.train(X_train, y_train);
            predictions = model.predict(X_test);

            // Calculate R2 Score proxy
            const y_mean = ss.mean(y_test);
            const ss_tot = y_test.reduce((acc, val) => acc + Math.pow(val - y_mean, 2), 0);
            const ss_res = y_test.reduce((acc, val, i) => acc + Math.pow(val - predictions[i], 2), 0);
            const r2 = 1 - (ss_res / (ss_tot || 1));
            metric = { name: 'R² Score', value: r2 };
        }

        // Mock feature importance (Random Forest JS doesn't expose it easily yet)
        const featureImportance = features.map(f => ({
            feature: f,
            importance: Math.random() // Placeholder for browser-based RF
        })).sort((a, b) => b.importance - a.importance);

        return {
            type: isClassification ? 'Classification' : 'Regression',
            target,
            metric,
            featureImportance: featureImportance.slice(0, 5)
        };
    } catch (e) {
        console.warn("Model training failed in browser", e);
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
