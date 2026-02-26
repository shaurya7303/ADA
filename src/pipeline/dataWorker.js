import Papa from 'papaparse';
import { processDataset } from './ingestionLayer';
import { runAnalysis } from './orchestrator';
import { trainModel } from './intelligenceLayer';

self.onmessage = (e) => {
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
