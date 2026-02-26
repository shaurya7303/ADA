import { computeDescriptiveStats, generateCorrelationMatrix, getStrongestRelationships } from './statisticalLayer';
import { trainModel } from './intelligenceLayer';
import { runAnomalyDetection } from './anomaly_engine';
import { generateExplanation } from './explanationLayer';

/**
 * Orchestrator: Analyzes the dataset to extract insights.
 * @param {Array<Object>} cleanedData 
 * @param {Object} metadata 
 * @returns {Object} insights 
 */
export const runAnalysis = (cleanedData, metadata, targetVariable = null) => {
    // 1. Detect columns to use for correlation (numeric + encoded categorical)
    const analysisColumns = Object.keys(metadata.dataTypes).reduce((acc, col) => {
        if (metadata.dataTypes[col] === 'numeric') {
            acc.push(col);
        } else if (metadata.dataTypes[col] === 'categorical' && cleanedData[0].hasOwnProperty(`__enc_${col}`)) {
            acc.push(`__enc_${col}`);
        }
        return acc;
    }, []);

    const numericOnlyColumns = Object.keys(metadata.dataTypes).filter(c => metadata.dataTypes[c] === 'numeric');

    // 2. Compute descriptive statistics
    const descriptiveStats = computeDescriptiveStats(cleanedData, numericOnlyColumns);

    // 3. Flag highly skewed features
    const skewedFeatures = [];
    Object.entries(descriptiveStats).forEach(([col, stats]) => {
        if (Math.abs(stats.skewness) > 1) { // High skewness threshold
            skewedFeatures.push({
                feature: col,
                skewness: stats.skewness,
                type: stats.skewness > 0 ? 'Right/Positive' : 'Left/Negative'
            });
        }
    });

    // 4. Generate Correlation Matrix
    const correlationMatrix = generateCorrelationMatrix(cleanedData, analysisColumns);

    // 5. Identify Strongest Relationships
    const topRelationships = getStrongestRelationships(correlationMatrix, 0.4);

    // 6. Train Predictive Model (Intelligence Layer)
    let modelResults = null;
    let fallbackTarget = targetVariable;

    // Auto-select target if none provided (pick the last numeric column)
    if (!fallbackTarget && numericOnlyColumns.length > 0) {
        fallbackTarget = numericOnlyColumns[numericOnlyColumns.length - 1];
    }

    if (fallbackTarget && numericOnlyColumns.length > 1) {
        const features = numericOnlyColumns.filter(c => c !== fallbackTarget).slice(0, 10); // max 10 features for speed
        modelResults = trainModel(cleanedData, features, fallbackTarget);
    }

    // 7. Anomaly Detection Engine
    const anomalyEngineResults = runAnomalyDetection(cleanedData, metadata);

    const rawResults = {
        descriptiveStats,
        skewedFeatures,
        correlationMatrix,
        topRelationships,
        modelResults,
        anomalies: anomalyEngineResults // Override with advanced framework payload
    };

    // 8. Explanation Layer Validation
    const businessExplanation = generateExplanation(rawResults, metadata);

    return {
        ...rawResults,
        businessExplanation
    };
};
