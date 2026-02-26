import Papa from 'papaparse';
import * as ss from 'simple-statistics';

/**
 * Wraps PapaParse inside a promise.
 * @param {File} file 
 * @returns {Promise<Array<Object>>} rawData 
 */
export const parseCSVFile = (file) => {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                if (results.errors.length > 0 && results.data.length === 0) {
                    reject(new Error("Failed to parse CSV."));
                } else {
                    resolve(results.data);
                }
            },
            error: (err) => {
                reject(err);
            }
        });
    });
};

/**
 * Validates, cleans, and encodes a parsed dataset.
 * @param {Array<Object>} rawData Array of row objects
 * @returns {Object} { cleanedData, metadata }
 */
export const processDataset = (rawData) => {
    if (!rawData || rawData.length === 0) {
        throw new Error("Dataset is empty.");
    }

    const columns = Object.keys(rawData[0]);
    const rowCount = rawData.length;
    const colCount = columns.length;

    // Detect data types
    const dataTypes = {};
    columns.forEach(col => {
        dataTypes[col] = 'numeric'; // Assume numeric initially
        for (let i = 0; i < Math.min(100, rowCount); i++) {
            const val = rawData[i][col];
            if (val !== null && val !== undefined && val !== '') {
                if (isNaN(Number(val))) {
                    dataTypes[col] = 'categorical';
                    break;
                }
            }
        }
    });

    // Calculate distributions for imputation
    const distributions = {};
    columns.forEach(col => {
        const values = rawData.map(row => row[col]).filter(v => v !== null && v !== undefined && v !== '');
        if (dataTypes[col] === 'numeric') {
            const nums = values.map(Number);
            distributions[col] = {
                mean: nums.length > 0 ? ss.mean(nums) : 0,
            };
        } else {
            const counts = {};
            let maxCount = 0;
            let mode = '';
            values.forEach(v => {
                counts[v] = (counts[v] || 0) + 1;
                if (counts[v] > maxCount) {
                    maxCount = counts[v];
                    mode = v;
                }
            });
            distributions[col] = { mode: mode || 'Unknown' };
        }
    });

    // Clean and Impute Missing Values Map Categoricals
    const uniqueCategories = {};
    columns.forEach(col => {
        if (dataTypes[col] === 'categorical') {
            uniqueCategories[col] = Array.from(new Set(rawData.map(row => row[col]).filter(Boolean)));
        }
    });

    const cleanedData = rawData.map(row => {
        const newRow = { ...row };
        columns.forEach(col => {
            const val = newRow[col];
            const isMissing = val === null || val === undefined || val === '';

            if (isMissing) {
                newRow[col] = dataTypes[col] === 'numeric'
                    ? distributions[col].mean.toString()
                    : distributions[col].mode;
            }

            // Encode Categorical Strings (Label Encoding as simple numeric value mapping for correlation/models later)
            if (dataTypes[col] === 'categorical') {
                const categoryIdx = uniqueCategories[col].indexOf(newRow[col]);
                newRow[`__enc_${col}`] = categoryIdx !== -1 ? categoryIdx : 0;
            } else {
                newRow[col] = Number(newRow[col]); // Cast string numbers to Number
            }
        });
        return newRow;
    });

    const metadata = {
        rowCount,
        colCount,
        columns,
        dataTypes
    };

    return { cleanedData, metadata };
};
