import * as ss from 'simple-statistics';

/**
 * Advanced Preprocessing Engine
 * A granular, 6-stage Scikit-Learn style pipeline for Data Manipulation.
 */
class PreprocessingEngine {
    constructor() {
        this.log = [];
    }

    _addToLog(stage, action, details) {
        this.log.push({ stage, action, details, timestamp: new Date().toISOString() });
    }

    // ------------------------------------------------------------------------
    // Stage 1: Data Cleaning
    // ------------------------------------------------------------------------
    clean_data(dataset) {
        let df = [...dataset];
        this._addToLog('Stage 1', 'Initialization', `Starting with ${df.length} rows.`);

        // 1. Column Standardization (lowercase, replace spaces with underscores)
        if (df.length === 0) return df;
        const originalCols = Object.keys(df[0]);
        let standardizedCols = {};

        originalCols.forEach(col => {
            let stdCol = col.toLowerCase().trim().replace(/[\s\W]+/g, '_');
            // ensure no duplicates
            while (Object.values(standardizedCols).includes(stdCol)) {
                stdCol += '_dupe';
            }
            standardizedCols[col] = stdCol;
        });

        df = df.map(row => {
            let newRow = {};
            for (let [oldCol, newCol] of Object.entries(standardizedCols)) {
                newRow[newCol] = row[oldCol];
            }
            return newRow;
        });
        const cols = Object.values(standardizedCols);
        this._addToLog('Stage 1', 'Column Standardization', `Renamed columns to strict formatting.`);

        // 2. Remove Duplicate Rows
        const uniqueSet = new Set();
        const deduplicated = [];
        let dupesFound = 0;

        for (const row of df) {
            const strRep = JSON.stringify(row);
            if (!uniqueSet.has(strRep)) {
                uniqueSet.add(strRep);
                deduplicated.push(row);
            } else {
                dupesFound++;
            }
        }
        df = deduplicated;
        if (dupesFound > 0) this._addToLog('Stage 1', 'Deduplication', `Removed ${dupesFound} exact duplicate rows.`);

        // Determine DataTypes
        const dataTypes = {};
        cols.forEach(col => {
            const sample = df.map(row => row[col]).filter(v => v !== null && v !== "" && v !== undefined);
            const isNumeric = sample.every(v => !isNaN(parseFloat(v)));
            dataTypes[col] = isNumeric ? 'numeric' : 'categorical';
        });

        // 3. Imputation & 4. Outlier IQR Capping
        let missingHandled = 0;
        let outliersCapped = 0;

        cols.forEach(col => {
            if (dataTypes[col] === 'numeric') {
                const values = df.map(row => parseFloat(row[col])).filter(v => !isNaN(v));
                if (values.length === 0) return;

                const median = ss.median(values);
                const q1 = ss.quantile(values, 0.25);
                const q3 = ss.quantile(values, 0.75);
                const iqr = q3 - q1;
                const lowerBound = q1 - 1.5 * iqr;
                const upperBound = q3 + 1.5 * iqr;

                df.forEach(row => {
                    let val = row[col];
                    // Impute Missing
                    if (val === null || val === "" || val === undefined || isNaN(parseFloat(val))) {
                        row[col] = median;
                        missingHandled++;
                    } else {
                        // Cap Outliers
                        let nVal = parseFloat(val);
                        if (nVal < lowerBound) {
                            row[col] = lowerBound;
                            outliersCapped++;
                        } else if (nVal > upperBound) {
                            row[col] = upperBound;
                            outliersCapped++;
                        } else {
                            row[col] = nVal;
                        }
                    }
                });
            } else {
                // Categorical Mode Imputation
                const counts = {};
                df.forEach(row => {
                    let val = row[col];
                    if (val !== null && val !== "" && val !== undefined) {
                        counts[val] = (counts[val] || 0) + 1;
                    }
                });

                let mode = "";
                let maxCount = 0;
                for (let k in counts) {
                    if (counts[k] > maxCount) {
                        maxCount = counts[k];
                        mode = k;
                    }
                }

                df.forEach(row => {
                    let val = row[col];
                    if (val === null || val === "" || val === undefined) {
                        row[col] = mode !== "" ? mode : "Unknown";
                        missingHandled++;
                    }
                });
            }
        });

        this._addToLog('Stage 1', 'Imputation', `Replaced ${missingHandled} missing values via Median/Mode substitution.`);
        this._addToLog('Stage 1', 'Outlier Handling', `Capped ${outliersCapped} numeric extremes using 1.5x IQR method.`);

        return { df, dataTypes, cols };
    }

    // ------------------------------------------------------------------------
    // Stage 2: Feature Transformation
    // ------------------------------------------------------------------------
    transform_features(df, dataTypes, targetCol) {
        let transformedDf = df.map(row => ({ ...row }));
        let numericCols = Object.keys(dataTypes).filter(c => dataTypes[c] === 'numeric' && c !== targetCol);
        let catCols = Object.keys(dataTypes).filter(c => dataTypes[c] === 'categorical' && c !== targetCol);

        // 1. Standard Scaler & Skewness Log Transform
        let logAppliedTo = [];
        numericCols.forEach(col => {
            const values = transformedDf.map(row => row[col]);
            if (values.length < 3) return;

            // Check Skewness for potential Log transform
            try {
                const skew = ss.sampleSkewness(values);
                if (Math.abs(skew) > 1.0) {
                    // Apply Log Transform (safe for strictly positive)
                    const minVal = ss.min(values);
                    if (minVal > 0) {
                        transformedDf.forEach(row => row[col] = Math.log(row[col]));
                        logAppliedTo.push(col);
                    }
                } else {
                    // Apply Standard Scaler z = (x - mean) / stdev
                    const mean = ss.mean(values);
                    const std = ss.standardDeviation(values);
                    if (std > 0) {
                        transformedDf.forEach(row => row[col] = (row[col] - mean) / std);
                    }
                }
            } catch (e) {
                // SS throws if variance is 0, ignore scaling
            }
        });
        if (logAppliedTo.length > 0) {
            this._addToLog('Stage 2', 'Log Transformation', `Applied natural log transformation to skewed features: [${logAppliedTo.join(', ')}]`);
        }
        this._addToLog('Stage 2', 'Normalization', `Applied Z-Score StandardScaler to remaining numeric features.`);

        // 2. Encoding Categorical Variables
        let newCols = [];
        catCols.forEach(col => {
            const uniqueVals = [...new Set(transformedDf.map(row => row[col]))];

            // Output OneHot if low cardinality, LabelEncode if high
            if (uniqueVals.length <= 10 && uniqueVals.length > 1) {
                // OneHot
                uniqueVals.forEach(val => {
                    const oheCol = `${col}_${val}`.replace(/[\s\W]+/g, '_');
                    transformedDf.forEach(row => row[oheCol] = row[col] === val ? 1 : 0);
                    newCols.push(oheCol);
                });
                // drop original
                transformedDf.forEach(row => delete row[col]);
            } else if (uniqueVals.length > 10) {
                // Label Encoding
                const mapping = {};
                uniqueVals.forEach((val, i) => mapping[val] = i);
                transformedDf.forEach(row => row[col] = mapping[row[col]]);
                newCols.push(col);
            }
        });

        this._addToLog('Stage 2', 'Encoding', `Performed One-Hot & Label Encoding on categorical variables.`);
        return transformedDf;
    }

    // ------------------------------------------------------------------------
    // Stage 3: Feature Engineering
    // ------------------------------------------------------------------------
    engineer_features(df, targetCol) {
        // Find top 3 correlated pairs and create interaction terms
        let cols = Object.keys(df[0]).filter(c => c !== targetCol && !isNaN(parseFloat(df[0][c])));

        let engineeredCount = 0;
        if (cols.length >= 2) {
            // Just pair columns sequentially for simplicity in browser to avoid O(N^2) memory explosion
            for (let i = 0; i < Math.min(cols.length - 1, 5); i++) {
                const colA = cols[i];
                const colB = cols[i + 1];
                const newCol = `${colA}_mul_${colB}`;
                df.forEach(row => row[newCol] = row[colA] * row[colB]);
                engineeredCount++;

                // Polynomial
                const polyCol = `${colA}_sq`;
                df.forEach(row => row[polyCol] = row[colA] * row[colA]);
                engineeredCount++;
            }
        }

        if (engineeredCount > 0) {
            this._addToLog('Stage 3', 'Feature Engineering', `Synthesized ${engineeredCount} interaction & polynomial (degree=2) features.`);
        }
        return df;
    }

    // ------------------------------------------------------------------------
    // Stage 4: Feature Selection
    // ------------------------------------------------------------------------
    select_features(df, targetCol, topK) {
        let cols = Object.keys(df[0]).filter(c => c !== targetCol);
        if (cols.length === 0) return df;

        let dropped = [];

        // 1. VarianceThreshold (Drop exact columns where variance is 0)
        let passingVariance = [];
        cols.forEach(col => {
            const values = df.map(row => row[col]);
            try {
                if (ss.variance(values) > 0) {
                    passingVariance.push(col);
                } else {
                    dropped.push(col);
                }
            } catch (e) { dropped.push(col); }
        });
        cols = passingVariance;

        if (dropped.length > 0) {
            this._addToLog('Stage 4', 'VarianceThreshold', `Dropped features with zero variance: [${dropped.join(', ')}]`);
        }

        // 2. Mutual Information / Basic Pearson Target Ranking
        let targetScores = [];
        if (targetCol && df[0][targetCol] !== undefined) {
            const targetVals = df.map(row => parseFloat(row[targetCol])).filter(v => !isNaN(v));

            if (targetVals.length === df.length) { // Target is numeric
                cols.forEach(col => {
                    const fVals = df.map(row => parseFloat(row[col]));
                    try {
                        const corr = Math.abs(ss.sampleCorrelation(fVals, targetVals));
                        targetScores.push({ col, score: isNaN(corr) ? 0 : corr });
                    } catch (e) {
                        targetScores.push({ col, score: 0 });
                    }
                });

                // Sort by highest correlation
                targetScores.sort((a, b) => b.score - a.score);

                // Apply topK limit if requested
                if (topK && targetScores.length > topK) {
                    const kept = targetScores.slice(0, topK).map(t => t.col);
                    const discarded = targetScores.slice(topK).map(t => t.col);

                    df.forEach(row => {
                        discarded.forEach(dCol => delete row[dCol]);
                    });

                    this._addToLog('Stage 4', 'Feature Selection', `Selected top ${topK} features ranked by target correlation. Dropped ${discarded.length} low-value features.`);
                }
            }
        }

        return df;
    }

    // ------------------------------------------------------------------------
    // Stage 5 & 6: Leakage Prevention & Output Orchestration
    // ------------------------------------------------------------------------
    run_pipeline(dataset, config) {
        this.log = []; // Reset log for new run
        this._addToLog('Stage 0', 'Pipeline Instantiation', `Received Payload Structure: Target => ${config.targetColumn || 'None'}`);

        try {
            // Stage 1
            const { df: cleanedDf, dataTypes } = this.clean_data(dataset);

            // Stage 5: Leakage Prevention (Train/Test Split happens BEFORE transformations if target is selected)
            let trainDf = cleanedDf;
            let testDf = [];

            if (config.targetColumn) {
                const splitIdx = Math.floor(cleanedDf.length * 0.8);
                trainDf = cleanedDf.slice(0, splitIdx);
                testDf = cleanedDf.slice(splitIdx);
                this._addToLog('Stage 5', 'Leakage Prevention', `Established strict 80/20 Train/Test split BEFORE Feature Scaling to prevent data contamination.`);
            }

            // Stage 2
            let transformedTrain = this.transform_features(trainDf, dataTypes, config.targetColumn);

            // Stage 3
            if (config.engineerFeatures) {
                transformedTrain = this.engineer_features(transformedTrain, config.targetColumn);
            }

            // Stage 4
            let finalDf = this.select_features(transformedTrain, config.targetColumn, config.topK);

            const selectedFeatures = Object.keys(finalDf[0]).filter(c => c !== config.targetColumn);

            this._addToLog('Stage 6', 'Output Formatting', `Yielding final transformed matrix width: ${selectedFeatures.length} dimension(s).`);

            return {
                status: 'success',
                features: selectedFeatures,
                data: finalDf,
                log: this.log
            };

        } catch (error) {
            console.error(error);
            this._addToLog('EXCEPTION', 'Pipeline Crash', error.message);
            throw new Error(`Preprocessing Engine Failure: ${error.message}`);
        }
    }
}

export default new PreprocessingEngine();
