import React from 'react';
import { Navigate } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { LineChart, Database } from 'lucide-react';
import './Pages.css';

const Analysis = () => {
    const { dataset, metadata, analysisResults } = useData();

    if (!dataset) {
        return <Navigate to="/upload" replace />;
    }

    const { descriptiveStats } = analysisResults;

    return (
        <div className="page-container">
            <div className="page-header">
                <h2><LineChart className="inline-icon" /> Exploratory Analysis</h2>
                <p>Dataset preview and foundational descriptive statistics.</p>
            </div>

            <div className="card full-width mb-6">
                <div className="card-header pb-2">
                    <h3 className="card-title">Dataset Preview</h3>
                </div>
                <div className="table-responsive">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>#</th>
                                {metadata.columns.map(col => (
                                    <th key={col}>{col}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {dataset.slice(0, 10).map((row, idx) => (
                                <tr key={idx}>
                                    <td>{idx + 1}</td>
                                    {metadata.columns.map(col => (
                                        <td key={col}>{row[col]}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {dataset.length > 10 && <div className="table-footer">Showing first 10 rows of {metadata.rowCount}</div>}
                </div>
            </div>

            <div className="card full-width">
                <div className="card-header pb-2">
                    <h3 className="card-title">Descriptive Statistics</h3>
                </div>
                <div className="table-responsive">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Feature</th>
                                <th>Mean</th>
                                <th>Median</th>
                                <th>Min</th>
                                <th>Max</th>
                                <th>Std Dev</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Object.entries(descriptiveStats).map(([col, stats]) => (
                                <tr key={col}>
                                    <td className="font-medium">{col}</td>
                                    <td>{stats.mean.toFixed(2)}</td>
                                    <td>{stats.median.toFixed(2)}</td>
                                    <td>{stats.min.toFixed(2)}</td>
                                    <td>{stats.max.toFixed(2)}</td>
                                    <td>{stats.stddev.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default Analysis;
