import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { ShieldAlert, AlertTriangle, Fingerprint, Info, Search, ShieldCheck } from 'lucide-react';
import './Pages.css';

const AnomalyDashboard = () => {
    const { dataset, analysisResults } = useData();
    const [searchTerm, setSearchTerm] = useState('');
    const [filterSeverity, setFilterSeverity] = useState('All'); // 'All', 'High', 'Moderate'

    if (!dataset) {
        return <Navigate to="/upload" replace />;
    }

    const anomaliesData = analysisResults?.anomalies;

    // Filter Logic
    let displayList = anomaliesData?.anomalyList || [];

    if (filterSeverity !== 'All') {
        displayList = displayList.filter(a => a.severity === filterSeverity);
    }

    if (searchTerm) {
        const lowerSearch = searchTerm.toLowerCase();
        displayList = displayList.filter(a =>
            a.explaination.toLowerCase().includes(lowerSearch) ||
            Object.values(a.originalData).some(val =>
                String(val).toLowerCase().includes(lowerSearch)
            )
        );
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h2><ShieldAlert className="inline-icon" /> Anomaly Detection Engine</h2>
                <p>Advanced ensemble scanning utilizing Z-Score, LOF, and Isolation Forest algorithms to find outliers.</p>
            </div>

            {!anomaliesData ? (
                <div className="empty-state-card mx-auto mt-12 bg-[var(--card-bg)] border border-[var(--border-color)] p-8 text-center rounded-xl">
                    <ShieldCheck size={48} className="mx-auto text-emerald-500 mb-4 opacity-75" />
                    <h3 className="text-xl font-semibold text-[var(--text-main)] mb-2">No Anomalies Executed</h3>
                    <p className="text-[var(--text-muted)]">Upload a numeric dataset to automatically run the Anomaly Engine.</p>
                </div>
            ) : anomaliesData.totalAnomalies === 0 ? (
                <div className="empty-state-card mx-auto mt-12 bg-[var(--card-bg)] border border-[var(--border-color)] p-8 text-center rounded-xl">
                    <ShieldCheck size={48} className="mx-auto text-emerald-500 mb-4" />
                    <h3 className="text-xl font-semibold text-[var(--text-main)] mb-2">Dataset is Clean</h3>
                    <p className="text-[var(--text-muted)]">The ensemble engine scanned {anomaliesData.totalAnalyzed.toLocaleString()} rows and found zero outliers backing consensus.</p>
                </div>
            ) : (
                <>
                    {/* KPI Cards */}
                    <div className="kpi-grid mb-8">
                        <div className="kpi-card">
                            <h3 className="kpi-title">Rows Analyzed</h3>
                            <div className="kpi-value">{anomaliesData.totalAnalyzed.toLocaleString()}</div>
                        </div>
                        <div className="kpi-card border-l-4 border-l-red-500">
                            <h3 className="kpi-title text-red-500">Total Anomalies</h3>
                            <div className="kpi-value text-red-500">{anomaliesData.totalAnomalies.toLocaleString()}</div>
                        </div>
                        <div className="kpi-card border-l-4 border-l-orange-500">
                            <h3 className="kpi-title text-orange-500">Severe Flags</h3>
                            <div className="kpi-value text-orange-500">{anomaliesData.severeAnomalies.toLocaleString()}</div>
                        </div>
                        <div className="kpi-card border-l-4 border-l-yellow-500">
                            <h3 className="kpi-title text-yellow-600 dark:text-yellow-500">Moderate Flags</h3>
                            <div className="kpi-value text-yellow-600 dark:text-yellow-500">{anomaliesData.moderateAnomalies.toLocaleString()}</div>
                        </div>
                    </div>

                    <div className="card full-width">
                        <div className="card-header pb-2 flex-between flex-wrap gap-4">
                            <h3 className="card-title"><Fingerprint className="inline-icon" /> Anomaly Threat Matrix</h3>
                            <div className="flex gap-3">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" size={16} />
                                    <input
                                        type="text"
                                        placeholder="Search features or reasons..."
                                        className="pl-9 pr-3 py-2 text-sm bg-[var(--bg-color)] border border-[var(--border-color)] rounded-md text-[var(--text-main)] outline-none focus:border-[var(--accent-main)]"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </div>
                                <select
                                    className="p-2 text-sm bg-[var(--bg-color)] border border-[var(--border-color)] rounded-md text-[var(--text-main)] outline-none"
                                    value={filterSeverity}
                                    onChange={(e) => setFilterSeverity(e.target.value)}
                                >
                                    <option value="All">All Severities</option>
                                    <option value="High">High Severity (Multiple Flags)</option>
                                    <option value="Moderate">Moderate (Single Flag)</option>
                                </select>
                            </div>
                        </div>

                        <div className="card-content p-4 lg:p-6 bg-[var(--bg-color)]">
                            {displayList.length === 0 ? (
                                <div className="text-center p-8 text-[var(--text-muted)]">
                                    No anomalies match your current filters.
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {displayList.map((anomaly, idx) => (
                                        <div key={idx} className="anomaly-card">
                                            <div className="flex-between mb-3 border-b border-[var(--border-color)] pb-3">
                                                <div className="flex items-center gap-3">
                                                    <span className="font-mono text-xs bg-[var(--text-main)] text-[var(--bg-color)] px-2 py-1 rounded">
                                                        Row {anomaly.rowIndex}
                                                    </span>
                                                    <span className={`anomaly-pill ${anomaly.severity === 'High' ? 'severe' : 'moderate'}`}>
                                                        <AlertTriangle size={14} />
                                                        {anomaly.severity} Severity
                                                    </span>
                                                </div>
                                                <div className="flex gap-2">
                                                    {anomaly.methods.map(method => (
                                                        <span key={method} className="anomaly-method-tag">{method}</span>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <h4 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2 flex items-center gap-1">
                                                        <Info size={14} /> Engine Explanation
                                                    </h4>
                                                    <p className="text-sm text-[var(--text-main)] leading-relaxed">
                                                        {anomaly.explaination}
                                                    </p>
                                                </div>
                                                <div className="bg-[var(--bg-color)] border border-[var(--border-color)] rounded p-3 overflow-x-auto">
                                                    <h4 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                                                        Raw Numeric Signature
                                                    </h4>
                                                    <div className="flex gap-3 text-xs font-mono text-[var(--text-main)]">
                                                        {anomaliesData.featuresAnalyzed.slice(0, 5).map(feat => (
                                                            <div key={feat} className="flex flex-col">
                                                                <span className="text-[var(--text-muted)] truncate max-w-[80px]" title={feat}>{feat}</span>
                                                                <span>{Number(anomaly.originalData[feat]).toFixed(2)}</span>
                                                            </div>
                                                        ))}
                                                        {anomaliesData.featuresAnalyzed.length > 5 && (
                                                            <div className="flex flex-col justify-end text-[var(--text-muted)]">...</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default AnomalyDashboard;
