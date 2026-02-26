/**
 * anomaly_engine.js
 * Native JavaScript implementation of advanced anomaly detection algorithms.
 * Includes Z-Score, Local Outlier Factor (LOF) Proxy, and an Isolation Forest Proxy.
 */

/**
 * Z-Score Method
 * Flags anomalies that are > 3 standard deviations from the mean.
 * O(N) complexity per feature.
 */
function zScoreAnomalyDetection(dataMatrix, features, threshold = 3) {
    const anomalies = new Set();
    const metrics = {};

    // 1. Calculate Mean and StdDev for each feature
    features.forEach((feature, colIdx) => {
        let sum = 0;
        let count = 0;
        for (let rowIdx = 0; rowIdx < dataMatrix.length; rowIdx++) {
            const val = dataMatrix[rowIdx][colIdx];
            if (val !== null && !isNaN(val)) {
                sum += val;
                count++;
            }
        }
        const mean = count > 0 ? sum / count : 0;

        let varianceSum = 0;
        for (let rowIdx = 0; rowIdx < dataMatrix.length; rowIdx++) {
            const val = dataMatrix[rowIdx][colIdx];
            if (val !== null && !isNaN(val)) {
                varianceSum += Math.pow(val - mean, 2);
            }
        }
        const stdDev = count > 1 ? Math.sqrt(varianceSum / (count - 1)) : 0;
        metrics[feature] = { mean, stdDev };
    });

    // 2. Identify Outliers
    const rowDetails = new Array(dataMatrix.length).fill(null).map(() => ({ score: 0, reason: null }));

    for (let rowIdx = 0; rowIdx < dataMatrix.length; rowIdx++) {
        let maxZScore = 0;
        let primaryDriver = null;

        features.forEach((feature, colIdx) => {
            const val = dataMatrix[rowIdx][colIdx];
            const { mean, stdDev } = metrics[feature];

            if (val !== null && !isNaN(val) && stdDev > 0) {
                const zScore = Math.abs((val - mean) / stdDev);
                if (zScore > maxZScore) {
                    maxZScore = zScore;
                    primaryDriver = { feature, val, zScore };
                }
            }
        });

        if (maxZScore > threshold) {
            anomalies.add(rowIdx);
            rowDetails[rowIdx] = {
                score: maxZScore,
                reason: `Z-Score flag: ${primaryDriver.feature} value ${primaryDriver.val.toFixed(2)} is ${(primaryDriver.zScore).toFixed(1)} standard deviations from the mean.`
            };
        }
    }

    return { flaggedRows: anomalies, details: rowDetails };
}

/**
 * Euclidean Distance Helper
 */
function euclideanDistance(row1, row2) {
    let sum = 0;
    for (let i = 0; i < row1.length; i++) {
        const diff = row1[i] - row2[i];
        if (!isNaN(diff)) {
            sum += diff * diff;
        }
    }
    return Math.sqrt(sum);
}

/**
 * Local Outlier Factor (LOF) Proxy
 * O(N^2) complexity. Uses a K-Nearest Neighbors density estimation.
 * Sparse spots are flagged as anomalies. Subsamples to max 1000 rows to prevent UI freezing.
 */
function lofAnomalyDetection(dataMatrix, features, k = 5, subsampleLimit = 1000) {
    const anomalies = new Set();
    const rowDetails = new Array(dataMatrix.length).fill(null).map(() => ({ score: 0, reason: null }));

    // Safety limit for O(N^2) algo
    const analyzeLength = Math.min(dataMatrix.length, subsampleLimit);
    const kDistances = new Array(analyzeLength);

    // 1. Calculate K-Distances for all points
    for (let i = 0; i < analyzeLength; i++) {
        const distances = [];
        for (let j = 0; j < analyzeLength; j++) {
            if (i !== j) {
                distances.push({ index: j, dist: euclideanDistance(dataMatrix[i], dataMatrix[j]) });
            }
        }
        distances.sort((a, b) => a.dist - b.dist);
        kDistances[i] = distances.slice(0, k);
    }

    // 2. Calculate Local Reachability Density (LRD)
    const lrds = new Array(analyzeLength);
    for (let i = 0; i < analyzeLength; i++) {
        let reachabilitySum = 0;
        const neighbors = kDistances[i];

        for (let n of neighbors) {
            // reachability distance is max(k-distance of neighbor, actual distance)
            const neighborMaxDist = kDistances[n.index][k - 1]?.dist || 0;
            reachabilitySum += Math.max(neighborMaxDist, n.dist);
        }

        lrds[i] = reachabilitySum > 0 ? neighbors.length / reachabilitySum : 0;
    }

    // 3. Calculate LOF
    let totalLof = 0;
    const lofs = new Array(analyzeLength);
    for (let i = 0; i < analyzeLength; i++) {
        let lrdRatioSum = 0;
        const neighbors = kDistances[i];

        for (let n of neighbors) {
            const neighborLrd = lrds[n.index] || 1;
            lrdRatioSum += neighborLrd / (lrds[i] || 1); // Avoid div by zero
        }

        lofs[i] = lrdRatioSum / neighbors.length;
        totalLof += lofs[i];
    }

    // 4. Threshold Threshold (Mean LOF + 2 StdDev usually, but we simplify to > 1.5)
    // Points with LOF substantially > 1 are outliers
    const lofThreshold = 1.8;

    for (let i = 0; i < analyzeLength; i++) {
        if (lofs[i] > lofThreshold) {
            anomalies.add(i);

            // Find most unusual feature (furthest from neighbor average) for reason
            let maxDiff = 0;
            let anomalyDriver = features[0];

            features.forEach((feat, colIdx) => {
                let neighborAvg = 0;
                kDistances[i].forEach(n => neighborAvg += dataMatrix[n.index][colIdx]);
                neighborAvg /= k;

                const val = dataMatrix[i][colIdx];
                const diffRatio = Math.abs(val - neighborAvg) / (Math.abs(neighborAvg) || 1);

                if (diffRatio > maxDiff) {
                    maxDiff = diffRatio;
                    anomalyDriver = feat;
                }
            });

            rowDetails[i] = {
                score: lofs[i],
                reason: `LOF flag: Data point resides in a highly sparse spatial cluster. Driven by unusual variation in ${anomalyDriver}.`
            };
        }
    }

    return { flaggedRows: anomalies, details: rowDetails };
}

/**
 * Isolation Forest Proxy
 * Builds Random Trees. Shorter average path lengths denote anomalies.
 */
function isolationForestAnomalyDetection(dataMatrix, features, numTrees = 50, subsampleSize = 256) {
    const anomalies = new Set();
    const rowDetails = new Array(dataMatrix.length).fill(null).map(() => ({ score: 0, reason: null }));

    const sampleSize = Math.min(dataMatrix.length, subsampleSize);

    // Build a single random tree recursively
    function buildRandomTree(dataIndices, currentHeight, heightLimit) {
        if (currentHeight >= heightLimit || dataIndices.length <= 1) {
            return { size: dataIndices.length }; // Leaf Node
        }

        // Pick random feature
        const featIdx = Math.floor(Math.random() * features.length);

        // Find MIN/MAX for feature in current subset
        let min = Infinity;
        let max = -Infinity;
        for (let i of dataIndices) {
            const val = dataMatrix[i][featIdx];
            if (val < min) min = val;
            if (val > max) max = val;
        }

        if (min === max) {
            return { size: dataIndices.length }; // Cannot split further
        }

        // Pick random split value between MIN and MAX
        const splitVal = min + Math.random() * (max - min);

        const leftIndices = [];
        const rightIndices = [];
        for (let i of dataIndices) {
            if (dataMatrix[i][featIdx] < splitVal) {
                leftIndices.push(i);
            } else {
                rightIndices.push(i);
            }
        }

        return {
            featIdx,
            splitVal,
            left: buildRandomTree(leftIndices, currentHeight + 1, heightLimit),
            right: buildRandomTree(rightIndices, currentHeight + 1, heightLimit)
        };
    }

    // Traverse the tree to find path length
    function getPathLength(row, tree, currentLength) {
        if (tree.size !== undefined) {
            // Approx adjustment factor for unbuilt branches
            const c = (tree.size > 2) ? 2.0 * (Math.log(tree.size - 1) + 0.5772156649) - (2.0 * (tree.size - 1) / tree.size) : 0;
            return currentLength + c;
        }

        const val = row[tree.featIdx];
        if (val < tree.splitVal) {
            return getPathLength(row, tree.left, currentLength + 1);
        } else {
            return getPathLength(row, tree.right, currentLength + 1);
        }
    }

    // 1. Build Forest
    const heightLimit = Math.ceil(Math.log2(sampleSize));
    const forest = [];

    // Generate indices for bootstrap
    const totalIndices = Array.from({ length: dataMatrix.length }, (_, i) => i);

    for (let i = 0; i < numTrees; i++) {
        // Sample without replacement (Fisher-Yates shuffle slice)
        const shuffled = [...totalIndices];
        for (let j = shuffled.length - 1; j > 0; j--) {
            const k = Math.floor(Math.random() * (j + 1));
            [shuffled[j], shuffled[k]] = [shuffled[k], shuffled[j]];
        }
        const sampleSub = shuffled.slice(0, sampleSize);

        forest.push(buildRandomTree(sampleSub, 0, heightLimit));
    }

    // 2. Evaluate all rows against Forest
    const cAverage = 2.0 * (Math.log(sampleSize - 1) + 0.5772156649) - (2.0 * (sampleSize - 1) / sampleSize);

    for (let rowIdx = 0; rowIdx < dataMatrix.length; rowIdx++) {
        const row = dataMatrix[rowIdx];
        let totalPathLength = 0;

        for (let tree of forest) {
            totalPathLength += getPathLength(row, tree, 0);
        }
        const avgPathLength = totalPathLength / numTrees;

        // Isolation Score: 0.5 is normal, closer to 1 is anomaly
        const anomalyScore = Math.pow(2, -(avgPathLength / cAverage));

        // Threshold usually > 0.6 indicates strong anomaly
        if (anomalyScore > 0.6) {
            anomalies.add(rowIdx);
            // For Isolation Forest, the score itself is the primary indicator and the reason
            // is derived from the isolation principle. It doesn't inherently provide a single
            // "feature driver" in the same way LOF does.
            rowDetails[rowIdx] = {
                score: anomalyScore,
                reason: `Isolation Forest flag: Data point required very few splits to isolate (Score: ${anomalyScore.toFixed(3)}), indicating it is highly distinctive from the dataset bulk.`
            };
        }
    }

    return { flaggedRows: anomalies, details: rowDetails };
}

/**
 * Main Export: Runs all 3 engines and performs Consensus Scoring
 */
export const runAnomalyDetection = (dataset, metadata) => {
    // 1. Prepare purely numeric data matrix
    const features = Object.keys(metadata.dataTypes).filter(c => metadata.dataTypes[c] === 'numeric');
    if (features.length === 0) return null;

    const dataMatrix = dataset.map(row => features.map(f => Number(row[f]) || 0));

    // 2. Execute Methods
    console.log("Running Z-Score Engine...");
    const zScoreRes = zScoreAnomalyDetection(dataMatrix, features);

    console.log("Running LOF Engine...");
    const lofRes = lofAnomalyDetection(dataMatrix, features);

    console.log("Running Isolation Forest Engine...");
    const iForestRes = isolationForestAnomalyDetection(dataMatrix, features);

    // 3. Consensus Scoring
    const finalAnomalies = [];
    let severeCount = 0;
    let moderateCount = 0;

    for (let i = 0; i < dataMatrix.length; i++) {
        const methodsFlagged = [];
        const explanations = [];

        if (zScoreRes.flaggedRows.has(i)) {
            methodsFlagged.push('Z-Score');
            explanations.push(zScoreRes.details[i].reason);
        }
        if (lofRes.flaggedRows.has(i)) {
            methodsFlagged.push('LOF');
            explanations.push(lofRes.details[i].reason);
        }
        if (iForestRes.flaggedRows.has(i)) {
            methodsFlagged.push('Isolation Forest');
            explanations.push(iForestRes.details[i].reason);
        }

        const matchCount = methodsFlagged.length;
        if (matchCount > 0) {
            const isSevere = matchCount >= 2; // High confidence if 2+ methods agree
            if (isSevere) severeCount++;
            else moderateCount++;

            finalAnomalies.push({
                rowIndex: i,
                originalData: dataset[i],
                severity: isSevere ? 'High' : 'Moderate',
                score: matchCount, // 1 to 3
                methods: methodsFlagged,
                explaination: explanations.join(' ')
            });
        }
    }

    // Sort by most severe first
    finalAnomalies.sort((a, b) => b.score - a.score);

    return {
        totalAnalyzed: dataMatrix.length,
        totalAnomalies: finalAnomalies.length,
        severeAnomalies: severeCount,
        moderateAnomalies: moderateCount,
        featuresAnalyzed: features,
        anomalyList: finalAnomalies, // The detailed list for UI consumption
        timestamp: new Date().toISOString()
    };
};
