/**
 * Explanation Layer: Converts statistical output into business-friendly insights
 */
export const generateExplanation = (results, metadata) => {
    const { topRelationships, skewedFeatures, modelResults, anomalies } = results;
    const report = [];

    // 1. Overview
    report.push(`### Executive Summary\nADA analyzed a dataset containing **${metadata.rowCount}** records across **${metadata.colCount}** features. `);

    // 2. Correlation Interpretations
    if (topRelationships.length > 0) {
        const top = topRelationships[0];
        const dir = top.correlation > 0 ? "positive" : "negative";
        report.push(`\n### Key Drivers\nThe strongest relationship detected was a **${dir} correlation (${Math.abs(top.correlation).toFixed(2)})** between **${top.featureA}** and **${top.featureB}**. `);
        report.push(`*Business Implication: As ${top.featureA} increases, ${top.featureB} tends to ${top.correlation > 0 ? "increase" : "decrease"}. This suggests a dependency that could be leveraged for operational planning.*`);
    } else {
        report.push(`\n### Key Drivers\nNo strong linear correlations were found between numeric variables, implying that features operate largely independently of one another.`);
    }

    // 3. Model Interpretation
    if (modelResults) {
        report.push(`\n### Predictive Intelligence\nA ${modelResults.bestModelName || 'Predictive'} algorithm was trained to predict **${modelResults.target}**. `);

        if (modelResults.type === 'Classification') {
            report.push(`The model achieved an **${modelResults.metric.name} of ${(modelResults.metric.value * 100).toFixed(1)}%**. `);
            if (modelResults.metric.value > 0.8) {
                report.push(`*Business Implication: The features provided have strong predictive power for categorizing ${modelResults.target}, indicating clear underlying patterns.*`);
            } else {
                report.push(`*Business Implication: The current features offer limited predictive power for ${modelResults.target}. Consider enriching the dataset with external variables.*`);
            }
        } else {
            report.push(`The model achieved an **${modelResults.metric.name} of ${modelResults.metric.value.toFixed(2)}**. `);
            if (modelResults.metric.value > 0.6) {
                report.push(`*Business Implication: We can reliably forecast ${modelResults.target} behavior based on these inputs.*`);
            } else {
                report.push(`*Business Implication: The linear variance in ${modelResults.target} is difficult to explain with the current dataset.*`);
            }
        }
    }

    // 4. Anomaly Implications
    if (anomalies && anomalies.length > 0) {
        const affectedFeatures = [...new Set(anomalies.map(a => a.feature))].join(", ");
        report.push(`\n### Risk & Anomalies\nADA detected **${anomalies.length} significant outliers** (Z-Score > 3) primarily affecting the following features: **${affectedFeatures}**. `);
        report.push(`*Business Implication: These records represent abnormal behavior (e.g. potential fraud, sensor malfunction, or extreme market events). It is highly recommended to manually review Row ${anomalies[0].row + 1} as a starting point.*`);
    } else {
        report.push(`\n### Risk & Anomalies\nThe dataset exhibits stable, normal distributions with no extreme mathematical outliers detected. Data integrity appears high.`);
    }

    // 5. Distribution Skewness
    if (skewedFeatures && skewedFeatures.length > 0) {
        report.push(`\n### Data Health\n**${skewedFeatures.length} highly skewed features** were flagged (e.g., ${skewedFeatures[0].feature} is heavily ${skewedFeatures[0].type.toLowerCase()}-skewed). Long-tail distributions often indicate non-linear growth patterns or power laws in customer behavior.`);
    }

    return report.join('\n');
};
