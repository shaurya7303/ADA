import * as ss from 'simple-statistics';

/**
 * EDAEngine: Backend exploratory data intelligence layer mapping raw DataFrames to chart data,
 * computing advanced statistics natively on the server, and generating structured insights.
 */
class EDAEngine {

    /**
     * Prevent plotting combinations that mathematically make no sense.
     */
    validate_inputs(df, graph_type, x_column, y_column, group_by) {
        if (!df || df.length === 0) {
            throw new Error("Dataset is empty or undefined.");
        }

        const cols = Object.keys(df[0]);
        if (x_column && !cols.includes(x_column)) throw new Error(`X Column ${x_column} not found in dataset.`);
        if (y_column && !cols.includes(y_column)) throw new Error(`Y Column ${y_column} not found in dataset.`);
        if (group_by && !cols.includes(group_by)) throw new Error(`Group Column ${group_by} not found in dataset.`);

        // Type Detection Helper
        const isNumeric = (col) => {
            for (let i = 0; i < Math.min(100, df.length); i++) {
                if (df[i][col] !== null && df[i][col] !== '') {
                    return !isNaN(Number(df[i][col]));
                }
            }
            return true;
        };

        if (graph_type === 'Histogram' || graph_type === 'Boxplot') {
            if (!x_column) throw new Error(`${graph_type} requires an X Column.`);
        }

        if (graph_type === 'Scatter') {
            if (!x_column || !y_column) throw new Error("Scatter plots require both X and Y numeric columns.");
            if (!isNumeric(x_column) || !isNumeric(y_column)) throw new Error("Scatter plots require NUMERIC X and Y axes.");
        }

        if (graph_type === 'Line') {
            if (!x_column || !y_column) throw new Error("Line plots require an X (Time/Category) and Y (Numeric) axis.");
            if (!isNumeric(y_column)) throw new Error("Line plot Y axis must be numeric.");
        }

        return true;
    }

    /**
     * Backend-exclusive statistical generation
     */
    compute_statistics(df, column) {
        if (!column) return null;

        const values = df.map(row => Number(row[column])).filter(v => !isNaN(v) && v !== null);
        if (values.length === 0) return null;

        const mean = ss.mean(values);
        const median = ss.median(values);
        const stdev = values.length > 1 ? ss.standardDeviation(values) : 0;

        // Simple Pearson Skewness = 3 * (Mean - Median) / StdDev
        const skewness = stdev === 0 ? 0 : (3 * (mean - median) / stdev);

        return {
            count: values.length,
            mean: mean,
            median: median,
            stdev: stdev,
            skewness: skewness,
            min: ss.min(values),
            max: ss.max(values)
        };
    }

    /**
     * Transpose Raw Data into grouped Arrays natively formatted for Recharts
     */
    generate_chart_data(df, graph_type, x_column, y_column, group_by, aggregation = 'mean', filters = []) {
        console.log(`Generating ${graph_type} chart data...`);
        let processedData = [...df];

        // 1. Apply Filters
        if (filters && filters.length > 0) {
            filters.forEach(f => {
                if (f.operator === 'equals') processedData = processedData.filter(row => row[f.column] == f.value);
                if (f.operator === 'greater') processedData = processedData.filter(row => Number(row[f.column]) > Number(f.value));
                if (f.operator === 'less') processedData = processedData.filter(row => Number(row[f.column]) < Number(f.value));
            });
        }

        // 2. Chart specific transformations
        if (graph_type === 'Scatter' || graph_type === 'Heatmap') {
            // Raw return (maybe capped for UI performance)
            return processedData.slice(0, 5000).map(row => ({
                x: Number(row[x_column]),
                y: y_column ? Number(row[y_column]) : 0,
                group: group_by ? row[group_by] : 'All'
            }));
        }

        if (graph_type === 'Histogram') {
            // If X is numeric, build bins. If categorical, value counts.
            const values = processedData.map(r => r[x_column]).filter(v => v !== null && v !== '');
            const isNum = !isNaN(Number(values[0]));

            if (!isNum) {
                // Categorical Bar (Value Counts)
                const counts = {};
                values.forEach(v => counts[v] = (counts[v] || 0) + 1);
                return Object.keys(counts).map(k => ({ x: k, count: counts[k] })).sort((a, b) => b.count - a.count).slice(0, 20);
            } else {
                // Numeric Histogram Bins (Scott's Rule approximation)
                const nums = values.map(Number);
                const min = ss.min(nums);
                const max = ss.max(nums);
                const binCount = Math.max(10, Math.floor(Math.sqrt(nums.length)));
                const binSize = (max - min) / binCount;

                const bins = Array.from({ length: binCount }, (_, i) => ({
                    x: `${(min + (i * binSize)).toFixed(1)} - ${(min + ((i + 1) * binSize)).toFixed(1)}`,
                    minVal: min + (i * binSize),
                    maxVal: min + ((i + 1) * binSize),
                    count: 0
                }));

                nums.forEach(v => {
                    for (let b of bins) {
                        if (v >= b.minVal && v <= b.maxVal) {
                            b.count++;
                            break;
                        }
                    }
                });
                return bins;
            }
        }

        if (graph_type === 'Bar' || graph_type === 'Line') {
            // Group by X, aggregate Y
            const groups = {};
            processedData.forEach(row => {
                const groupKey = row[x_column] || 'Unknown';
                if (!groups[groupKey]) groups[groupKey] = [];
                if (y_column && row[y_column] !== undefined && row[y_column] !== '') {
                    groups[groupKey].push(Number(row[y_column]));
                }
            });

            const aggData = Object.keys(groups).map(key => {
                const vals = groups[key];
                let aggValue = 0;

                if (vals.length > 0) {
                    if (aggregation === 'mean') aggValue = ss.mean(vals);
                    if (aggregation === 'sum') aggValue = ss.sum(vals);
                    if (aggregation === 'median') aggValue = ss.median(vals);
                    if (aggregation === 'count') aggValue = vals.length;
                } else if (!y_column || aggregation === 'count') {
                    // Just count occurrences of X if no Y is provided
                    aggValue = processedData.filter(r => r[x_column] == key).length;
                }

                return { x: key, y: aggValue };
            });

            // If line, try to sort X chronologically or numerically if possible
            if (graph_type === 'Line') {
                aggData.sort((a, b) => (!isNaN(Number(a.x)) && !isNaN(Number(b.x))) ? Number(a.x) - Number(b.x) : String(a.x).localeCompare(String(b.x)));
            } else {
                // If bar, auto-sort by descending Y
                aggData.sort((a, b) => b.y - a.y);
            }

            return aggData.slice(0, 50); // Cap chunks for UI safety
        }

        if (graph_type === 'Boxplot') {
            // We just need distributions for the frontend custom boxplot element
            const groups = {};
            processedData.forEach(row => {
                const groupKey = row[x_column] || 'Global';
                if (!groups[groupKey]) groups[groupKey] = [];
                if (y_column) groups[groupKey].push(Number(row[y_column]));
                else groups[groupKey].push(Number(row[x_column])); // univariate boxplot
            });

            return Object.keys(groups).map(k => {
                const vals = groups[k].filter(v => !isNaN(v));
                if (vals.length === 0) return null;
                return {
                    x: k,
                    min: ss.min(vals),
                    q1: ss.quantile(vals, 0.25),
                    median: ss.median(vals),
                    q3: ss.quantile(vals, 0.75),
                    max: ss.max(vals)
                };
            }).filter(Boolean);
        }

        return [];
    }

    /**
     * Converts raw math into structured natural language templates sent to UI
     */
    generate_insight(summary_stats, graph_type, x_column, y_column) {
        if (!summary_stats) return "No significant mathematical deviations detected in this view.";

        let insight = `Analysis of **${x_column}** `;
        if (y_column) insight += `and **${y_column}** `;

        if (graph_type === 'Histogram') {
            if (Math.abs(summary_stats.skewness) > 1.5) {
                insight += `reveals a highly skewed distribution (${summary_stats.skewness > 0 ? 'Right/Positive' : 'Left/Negative'} Skewness). Algorithms like Linear Regression may struggle with this unless log-transformed.`;
            } else {
                insight += `shows a relatively normal, balanced bell-curve distribution.`;
            }
        } else if (graph_type === 'Scatter') {
            insight += `indicates a standard deviation of ${summary_stats.stdev.toFixed(2)}. Look for dense clusters or distinct linear pathways indicating correlation.`;
        } else if (graph_type === 'Boxplot') {
            const iqr = summary_stats.q3 - summary_stats.q1; // NOTE: won't exist cleanly here, simplifying
            insight += `Highlights the median value of ${summary_stats.median.toFixed(2)}, demonstrating how the 50th percentile sits among the categories.`;
        } else {
            insight += `provides an average aggregate of ${summary_stats.mean.toFixed(2)} across the dataset.`;
        }

        return insight;
    }

    /**
     * Main Orchestrator API for the POST route
     */
    run_eda(df, config) {
        const { graph_type, x_column, y_column, group_by, aggregation, filters } = config;

        // 1. Validate Safe Inputs
        this.validate_inputs(df, graph_type, x_column, y_column, group_by);

        // 2. Generate Native Recharts Datamap
        const chart_data = this.generate_chart_data(df, graph_type, x_column, y_column, group_by, aggregation, filters);

        // 3. Mathematical Descriptives
        let summary_statistics = null;
        if (y_column) summary_statistics = this.compute_statistics(df, y_column);
        else if (x_column) summary_statistics = this.compute_statistics(df, x_column);

        // 4. Natural Language String
        const insight = this.generate_insight(summary_statistics, graph_type, x_column, y_column);

        return {
            chart_data,
            summary_statistics,
            insight,
            metadata: { rowCount: df.length, applied_aggregation: aggregation }
        };
    }
}

export default new EDAEngine();
