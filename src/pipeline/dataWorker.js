import Papa from 'papaparse';
import { processDataset } from './ingestionLayer';
import { runAnalysis } from './orchestrator';
import { trainModel } from './intelligenceLayer';
import automl from './automl';
import { generateLocalExplanation } from './explainability';
import { RandomForestRegression, RandomForestClassifier } from 'ml-random-forest';
import MultivariateLinearRegression from 'ml-regression-multivariate-linear';
import { DecisionTreeRegression, DecisionTreeClassifier } from 'ml-cart';
import LogisticRegression from 'ml-logistic-regression';
import { Matrix } from 'ml-matrix';

self.onmessage = async (e) => {
    const { action, file, dataset, metadata, target } = e.data;

    // Handle ad-hoc AI model training from the Intelligence page
    if (action === 'TRAIN') {
        try {
            self.postMessage({ status: 'Training Machine Learning Model...' });

            // Extract numeric features from metadata
            const numericOnlyColumns = Object.keys(metadata.dataTypes).filter(c => metadata.dataTypes[c] === 'numeric');
            let fallbackTarget = target;

            if (!fallbackTarget && numericOnlyColumns.length > 0) {
                fallbackTarget = numericOnlyColumns[numericOnlyColumns.length - 1];
            }

            let modelResults = null;
            if (fallbackTarget && numericOnlyColumns.length > 1) {
                // limit to top 10 features for speed
                const features = numericOnlyColumns.filter(c => c !== fallbackTarget).slice(0, 10);
                modelResults = trainModel(dataset, features, fallbackTarget);
            }

            self.postMessage({ success: true, modelResults });
        } catch (err) {
            self.postMessage({ error: err.message });
        }
        return;
    } else if (action === 'EXPLAIN') {
        try {
            self.postMessage({ status: 'Mathematical Modeling for Explanation...' });

            const { rowIndex, featureNames, bestModelId, type } = e.data;
            const numericOnlyColumns = Object.keys(metadata.dataTypes).filter(c => metadata.dataTypes[c] === 'numeric');
            let fallbackTarget = target;

            if (!fallbackTarget && numericOnlyColumns.length > 0) {
                fallbackTarget = numericOnlyColumns[numericOnlyColumns.length - 1];
            }

            // Extract numeric X and y accurately
            const X = [];
            const y = [];
            dataset.forEach(row => {
                const xRow = featureNames.map(f => Number(row[f]) || 0);
                X.push(xRow);
                let yVal = row[fallbackTarget];
                if (type === 'Classification' && typeof yVal === 'string') {
                    // For local explainer string class maps, just hash them to numeric
                    let unique = [...new Set(dataset.map(r => r[fallbackTarget]))];
                    yVal = unique.indexOf(yVal);
                } else {
                    yVal = Number(yVal) || 0;
                }
                y.push(yVal);
            });

            // Re-train the fast surrogate tree mathematically within the sandbox background thread
            let explainModel;
            const seedOptions = { seed: 42, maxFeatures: Math.max(1, Math.round(Math.sqrt(X[0].length))), replacement: true, useOobError: false, nEstimators: 10 };

            if (type === 'Regression') {
                if (bestModelId === 'rf') {
                    explainModel = new RandomForestRegression(seedOptions);
                    explainModel.train(X, y);
                } else if (bestModelId === 'dt') {
                    explainModel = new DecisionTreeRegression();
                    explainModel.train(X, y);
                } else if (bestModelId === 'lr') {
                    explainModel = new MultivariateLinearRegression(X, y.map(v => [v]));
                }
            } else {
                if (bestModelId === 'rf') {
                    explainModel = new RandomForestClassifier(seedOptions);
                    explainModel.train(X, y);
                } else if (bestModelId === 'dt') {
                    explainModel = new DecisionTreeClassifier();
                    explainModel.train(X, y);
                } else if (bestModelId === 'lr') {
                    explainModel = new LogisticRegression({ numSteps: 100, learningRate: 0.01 });
                    explainModel.train(new Matrix(X), Matrix.columnVector(y));
                }
            }

            if (!explainModel) throw new Error("Could not rebuild model for explanation.");

            // Generate row perturbation array
            const localExplanation = generateLocalExplanation(
                { model: explainModel, type },
                featureNames,
                X,
                rowIndex
            );

            self.postMessage({ success: true, localExplanation });
        } catch (err) {
            console.error("Worker Explanation Error:", err);
            self.postMessage({ errorAction: 'explain', error: err.message || JSON.stringify(err) });
        }
        return;
    }

    // Default Pipeline: Upload & Chunked Parsing
    const parsedData = [];
    let rowsProcessed = 0;

    self.postMessage({ status: 'Streaming and Parsing File Data...' });

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        worker: false,
        chunkSize: 1024 * 1024, // 1MB Chunks
        chunk: (results) => {
            // Push chunk data into our array cleanly without hitting V8 array limits
            for (let i = 0; i < results.data.length; i++) {
                parsedData.push(results.data[i]);
            }
            rowsProcessed += results.data.length;

            // Periodically report progress back up to the UI
            if (rowsProcessed % 10000 === 0) {
                self.postMessage({ status: `Streaming CSV: Parsed ${rowsProcessed.toLocaleString()} rows...` });
            }
        },
        complete: () => {
            if (parsedData.length === 0) {
                self.postMessage({ error: "Failed to parse CSV or file is empty." });
                return;
            }

            try {
                self.postMessage({ status: 'Cleaning DataFrame and imputing missing values...' });

                // 1. Process dataset in O(N)
                const { cleanedData, metadata } = processDataset(parsedData);

                self.postMessage({ status: 'Generating Correlation Matrix and Machine Learning baselines...' });

                // 2. Run analysis synchronously (since we are on a background thread)
                const analysisResults = runAnalysis(cleanedData, metadata);

                // 3. Prevent UI Deserialization Freezing
                // Transferring a 5,000,000 row string matrix via postMessage() halts the main thread during JSON.parse.
                // Since the UI only needs data for pagination and preview charts, we slice it to the first 5,000 rows.
                // NOTE: The descriptive stats, correlation matrix, and AI models have already been trained on the full 100% data!

                const uiSafeCleanedData = cleanedData.length > 5000 ? cleanedData.slice(0, 5000) : cleanedData;

                self.postMessage({
                    success: true,
                    cleanedData: uiSafeCleanedData,
                    metadata,
                    analysisResults
                });

            } catch (err) {
                self.postMessage({ error: err.message });
            }
        },
        error: (err) => {
            self.postMessage({ error: err.message });
        }
    });
};
