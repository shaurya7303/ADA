/**
 * Model Explainability Engine
 * Provides Native Javascript proxies for SHAP and Feature Importance
 */

/**
 * Calculates generic global Feature Importance via Permutation.
 * Works by evaluating the accuracy/error of the model, then systematically scrambling
 * one feature at a time. The larger the drop in performance, the higher the feature's importance.
 */
export const calculateGlobalFeatureImpact = (modelInfo, features, targetValues, dataMatrix) => {
    try {
        const { model, type } = modelInfo;
        const baselineScore = evaluateModel(model, type, dataMatrix, targetValues);
        const featureImpacts = [];

        features.forEach((feature, idx) => {
            // Create a perturbed copy of the matrix where this specific feature is scrambled
            const permutedMatrix = dataMatrix.map(row => [...row]);
            const columnValues = permutedMatrix.map(row => row[idx]);

            // Fisher-Yates shuffle the column
            for (let i = columnValues.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [columnValues[i], columnValues[j]] = [columnValues[j], columnValues[i]];
            }

            // Re-insert shuffled column
            permutedMatrix.forEach((row, i) => {
                row[idx] = columnValues[i];
            });

            // Score with destroyed feature
            const permutedScore = evaluateModel(model, type, permutedMatrix, targetValues);

            // Drop in performance is the impact
            // For Accuracy/R2 higher is better (drop is Baseline - Permuted)
            // For Error lower is better (drop is Permuted - Baseline)
            let impact = Math.max(0, baselineScore - permutedScore);

            featureImpacts.push({
                feature,
                impactValue: impact
            });
        });

        // Normalize impacts to percentages
        const totalImpact = featureImpacts.reduce((sum, f) => sum + f.impactValue, 0);

        let normalized = featureImpacts.map(f => ({
            feature: f.feature,
            impactValue: f.impactValue,
            impactPercentage: totalImpact > 0 ? (f.impactValue / totalImpact) * 100 : 0
        })).sort((a, b) => b.impactValue - a.impactValue); // Sort highest first

        // Handle edge case where no variance was found
        if (totalImpact === 0) {
            normalized = features.map(f => ({ feature: f, impactValue: 0, impactPercentage: 100 / features.length }));
        }

        return normalized;

    } catch (e) {
        console.warn("Explainability global impact calculation failed", e);
        return [];
    }
};

/**
 * Calculates a local SHAP-proxy explanation for a single row prediction.
 * Determines how much each individual feature pushed the model's output away from the base expected value.
 */
export const generateLocalExplanation = (modelInfo, features, dataMatrix, rowIndex) => {
    try {
        const { model, type } = modelInfo;
        const targetRow = dataMatrix[rowIndex];
        if (!targetRow) return null;

        // 1. Calculate Base Expected Value (Average prediction across dataset sample)
        const sampleSize = Math.min(100, dataMatrix.length);
        const sampleBase = dataMatrix.slice(0, sampleSize);
        let baseValue = 0;

        if (type === 'Classification') {
            // For classification, proxy probability or mode
            const preds = sampleBase.map(row => model.predict([row])[0]);
            baseValue = preds.filter(p => p === 1).length / preds.length; // rough probability of class 1
        } else {
            // For regression, average
            const preds = sampleBase.map(row => model.predict([row])[0]);
            baseValue = preds.reduce((a, b) => a + b, 0) / preds.length;
        }

        // 2. Calculate Actual Prediction
        const actualPrediction = model.predict([targetRow])[0];

        // 3. Calculate Marginal Contributions (SHAP Proxy)
        // We substitute each feature with its mean value from the dataset, and see how the prediction changes
        const impacts = [];

        features.forEach((feature, idx) => {
            // Find mean of this feature
            const meanVal = dataMatrix.reduce((sum, row) => sum + row[idx], 0) / dataMatrix.length;

            // Perturb target row: Replace feature with mean
            const perturbedRow = [...targetRow];
            perturbedRow[idx] = meanVal;

            const perturbedPrediction = model.predict([perturbedRow])[0];

            // Contribution = Actual - (Prediction when feature is Average)
            // If the feature being its actual value makes the prediction higher than when it's average,
            // then its actual value pushed the prediction UP.
            const contribution = actualPrediction - perturbedPrediction;

            impacts.push({
                feature,
                value: targetRow[idx],
                contribution: contribution,
                direction: contribution > 0 ? 'positive' : contribution < 0 ? 'negative' : 'neutral'
            });
        });

        // 4. Generate Natural Language Explanation
        const topContributors = [...impacts].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).slice(0, 3);
        let explanationText = `The model predicted **${actualPrediction.toFixed(2)}**. This is largely driven by `;
        if (topContributors.length > 0 && topContributors[0].contribution !== 0) {
            explanationText += `**${topContributors[0].feature}** (Value: ${topContributors[0].value.toFixed(2)}), which pushed the prediction ${topContributors[0].direction} by ${Math.abs(topContributors[0].contribution).toFixed(2)}.`;
        } else {
            explanationText = `The model predicted **${actualPrediction.toFixed(2)}**. The features provided neutral marginal contributions compared to the dataset baseline.`;
        }

        return {
            rowIndex,
            actualPrediction,
            baseValue,
            impacts: impacts.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)),
            explanationText
        };

    } catch (e) {
        console.warn("Local Explainability failed", e);
        return null;
    }
}

/**
 * Internal Helper: Scores a model using R2 for Regression, Accuracy for Classification
 */
const evaluateModel = (model, type, xMatrix, yArray) => {
    let score = 0;
    try {
        const predictions = model.predict(xMatrix);

        if (type === 'Regression') {
            // Calculate R2
            const meanY = yArray.reduce((acc, val) => acc + val, 0) / yArray.length;
            const ssTot = yArray.reduce((acc, val) => acc + Math.pow(val - meanY, 2), 0);
            const ssRes = yArray.reduce((acc, val, idx) => acc + Math.pow(val - predictions[idx], 2), 0);
            score = ssTot === 0 ? 0 : 1 - (ssRes / ssTot);
        } else {
            // Calculate Accuracy
            let correct = 0;
            predictions.forEach((p, idx) => {
                let rounded = Math.round(p);
                if (rounded === yArray[idx]) correct++;
            });
            score = correct / predictions.length;
        }
    } catch (e) {
        score = 0;
    }
    return score;
}
