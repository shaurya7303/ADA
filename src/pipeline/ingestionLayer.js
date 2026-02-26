import Papa from 'papaparse';
import * as ss from 'simple-statistics';

/**
 * Wraps PapaParse inside a promise and utilizes a Web Worker to prevent UI hangs on large files.
 * @param {File} file 
 * @returns {Promise<Array<Object>>} rawData 
 */
export const parseCSVFile = (file) => {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            worker: true, // Offloads parsing to a background thread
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
 * Stateful data pipeline that processes data in O(N).
 */
export const processDataset = (rawData) => {
    if (!rawData || rawData.length === 0) {
        throw new Error("Dataset is empty.");
    }

    const columns = Object.keys(rawData[0]);
    const rowCount = rawData.length;
    const colCount = columns.length;

    // 1. Quick Data Type Detection (Scan top 100 rows)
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

    // 2. Single-Pass Memory Efficient Scan for Imputations & Categoricals
    const sums = {};
    const numericCounts = {};
    const blockCounts = {}; // For calculating modes

    columns.forEach(col => {
        if (dataTypes[col] === 'numeric') {
            sums[col] = 0;
            numericCounts[col] = 0;
        } else {
            blockCounts[col] = {};
        }
    });

    for (let i = 0; i < rowCount; i++) {
        const row = rawData[i];
        columns.forEach(col => {
            const val = row[col];
            if (val !== null && val !== undefined && val !== '') {
                if (dataTypes[col] === 'numeric') {
                    sums[col] += Number(val);
                    numericCounts[col]++;
                } else {
                    blockCounts[col][val] = (blockCounts[col][val] || 0) + 1;
                }
            }
        });
    }

    // 3. Finalize Distribution Math & Build Fast O(1) Label Encoders
    const distributions = {};
    const fastCategoryMaps = {};

    columns.forEach(col => {
        if (dataTypes[col] === 'numeric') {
            distributions[col] = {
                mean: numericCounts[col] > 0 ? sums[col] / numericCounts[col] : 0
            };
        } else {
            let maxCount = 0;
            let mode = '';
            const allCats = Object.keys(blockCounts[col] || {});
            const lookup = {};

            allCats.forEach((cat, idx) => {
                lookup[cat] = idx;
                if (blockCounts[col][cat] > maxCount) {
                    maxCount = blockCounts[col][cat];
                    mode = cat;
                }
            });

            distributions[col] = { mode: mode || 'Unknown' };
            fastCategoryMaps[col] = lookup;
        }
    });

    // 4. Transform Output Data Efficiently
    const cleanedData = new Array(rowCount);
    for (let i = 0; i < rowCount; i++) {
        const row = rawData[i];
        const newRow = { ...row };

        columns.forEach(col => {
            let val = newRow[col];
            const isMissing = val === null || val === undefined || val === '';

            if (isMissing) {
                val = dataTypes[col] === 'numeric' ? distributions[col].mean : distributions[col].mode;
                newRow[col] = val;
            }

            if (dataTypes[col] === 'categorical') {
                const mapIdx = fastCategoryMaps[col][val];
                newRow[`__enc_${col}`] = mapIdx !== undefined ? mapIdx : 0;
            } else {
                newRow[col] = Number(val);
            }
        });
        cleanedData[i] = newRow;
    }

    const metadata = {
        rowCount,
        colCount,
        columns,
        dataTypes
    };

    return { cleanedData, metadata };
};
