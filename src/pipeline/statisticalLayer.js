import * as ss from 'simple-statistics';

/**
 * Computes descriptive statistics for numeric columns.
 */
export const computeDescriptiveStats = (data, numericColumns) => {
    const stats = {};
    numericColumns.forEach(col => {
        const values = data.map(row => row[col]);
        if (values.length > 0) {
            stats[col] = {
                mean: ss.mean(values),
                median: ss.median(values),
                min: ss.min(values),
                max: ss.max(values),
                stddev: values.length > 1 ? ss.standardDeviation(values) : 0,
                variance: values.length > 1 ? ss.variance(values) : 0,
                skewness: values.length > 2 ? ss.sampleSkewness(values) : 0
            };
        }
    });
    return stats;
};

/**
 * Generates a correlation matrix for numeric columns using Pearson correlation.
 */
export const generateCorrelationMatrix = (data, numericColumns) => {
    const matrix = [];
    for (let i = 0; i < numericColumns.length; i++) {
        const rowObj = { name: numericColumns[i] };
        const valuesI = data.map(row => row[numericColumns[i]]);

        for (let j = 0; j < numericColumns.length; j++) {
            if (i === j) {
                rowObj[numericColumns[j]] = 1;
            } else {
                const valuesJ = data.map(row => row[numericColumns[j]]);
                // Avoid correlation of constants or single samples
                if (valuesI.length < 2 || ss.standardDeviation(valuesI) === 0 || ss.standardDeviation(valuesJ) === 0) {
                    rowObj[numericColumns[j]] = 0;
                } else {
                    rowObj[numericColumns[j]] = ss.sampleCorrelation(valuesI, valuesJ);
                }
            }
        }
        matrix.push(rowObj);
    }
    return matrix;
};

/**
 * Identifies the strongest feature relationships based on correlation matrix.
 */
export const getStrongestRelationships = (correlationMatrix, threshold = 0.5) => {
    const relationships = [];
    const cols = correlationMatrix.map(r => r.name);

    for (let i = 0; i < cols.length; i++) {
        for (let j = i + 1; j < cols.length; j++) {
            const colA = cols[i];
            const colB = cols[j];
            const corr = correlationMatrix[i][colB];

            if (Math.abs(corr) >= threshold) {
                relationships.push({
                    featureA: colA,
                    featureB: colB,
                    correlation: corr,
                    strength: Math.abs(corr) > 0.8 ? 'Strong' : 'Moderate'
                });
            }
        }
    }
    // Sort by absolute correlation descending
    return relationships.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
};
