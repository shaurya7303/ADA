import React, { createContext, useState, useContext } from 'react';

const DataContext = createContext(null);

export const DataProvider = ({ children }) => {
    const [dataset, setDataset] = useState(null);
    const [metadata, setMetadata] = useState(null);
    const [analysisResults, setAnalysisResults] = useState(null);

    const setAnalysisData = (newData, newMeta, newResults = null) => {
        setDataset(newData);
        setMetadata(newMeta);
        if (newResults !== null) {
            setAnalysisResults(newResults);
        }
    };

    const clearData = () => {
        setDataset(null);
        setMetadata(null);
        setAnalysisResults(null);
    };

    return (
        <DataContext.Provider value={{
            dataset,
            metadata,
            analysisResults,
            setAnalysisResults,
            setAnalysisData,
            clearData
        }}>
            {children}
        </DataContext.Provider>
    );
};

export const useData = () => useContext(DataContext);
