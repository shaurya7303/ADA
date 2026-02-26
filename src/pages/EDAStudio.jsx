import React, { useState, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import { Navigate } from 'react-router-dom';
import { Activity, BarChart2, Loader2, Filter, AlertCircle } from 'lucide-react';
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend,
    ScatterChart, Scatter, ZAxis, LineChart, Line
} from 'recharts';
import './Pages.css';

const EDAStudio = () => {
    const { dataset, metadata } = useData();

    // Core Engine State
    const [graphType, setGraphType] = useState('Bar');
    const [xColumn, setXColumn] = useState('');
    const [yColumn, setYColumn] = useState('');
    const [groupBy, setGroupBy] = useState('');
    const [aggregation, setAggregation] = useState('mean');

    // Fetch State
    const [isComputing, setIsComputing] = useState(false);
    const [progress, setProgress] = useState(0);
    const [results, setResults] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);

    // Initial Dropdown Setup
    useEffect(() => {
        if (metadata && metadata.columns.length > 0) {
            setXColumn(metadata.columns[0]);
            setYColumn(metadata.columns.length > 1 ? metadata.columns[1] : "");
        }
    }, [metadata]);

    if (!dataset) {
        return <Navigate to="/upload" replace />;
    }

    const { columns, dataTypes } = metadata;
    const numericCols = columns.filter(c => dataTypes[c] === 'numeric');
    const catCols = columns.filter(c => dataTypes[c] === 'categorical');

    const handleGenerate = async () => {
        setIsComputing(true);
        setProgress(0);
        setErrorMsg(null);
        setResults(null);

        try {
            // 1. Start Background Task
            const startResponse = await fetch('/api/tasks/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'eda',
                    payload: {
                        dataset,
                        config: {
                            graph_type: graphType,
                            x_column: xColumn,
                            y_column: yColumn || null,
                            group_by: groupBy || null,
                            aggregation
                        }
                    }
                })
            });

            const startData = await startResponse.json();

            if (!startResponse.ok) {
                throw new Error(startData.error || 'Failed to start EDA task');
            }

            const taskId = startData.task_id;

            // 2. Poll Status
            const pollInterval = setInterval(async () => {
                try {
                    const statusRes = await fetch(`/api/tasks/status/${taskId}`);
                    const statusData = await statusRes.json();

                    if (statusData.progress !== undefined) {
                        setProgress(statusData.progress);
                    }

                    if (statusData.status === 'completed') {
                        clearInterval(pollInterval);

                        // 3. Fetch Final Result
                        const resultRes = await fetch(`/api/tasks/result/${taskId}`);
                        const resultData = await resultRes.json();

                        if (!resultRes.ok) throw new Error(resultData.error || 'Failed to fetch result');

                        setResults(resultData);
                        setIsComputing(false);
                    } else if (statusData.status === 'failed') {
                        clearInterval(pollInterval);
                        throw new Error(statusData.error || 'Task failed during processing');
                    }
                } catch (err) {
                    clearInterval(pollInterval);
                    setErrorMsg(err.message);
                    setIsComputing(false);
                }
            }, 1000); // Poll every 1 second

        } catch (err) {
            setErrorMsg(err.message);
            setIsComputing(false);
        }
    };

    // Render corresponding Recharts graph based on backend structured data
    const renderChart = () => {
        if (!results || !results.chart_data || results.chart_data.length === 0) {
            return <div className="flex items-center justify-center h-full text-muted">No chart data computed.</div>;
        }

        const data = results.chart_data;

        switch (graphType) {
            case 'Bar':
            case 'Histogram':
                return (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                            <XAxis dataKey="x" angle={-45} textAnchor="end" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                            <YAxis tick={{ fill: 'var(--text-muted)' }} />
                            <RechartsTooltip contentStyle={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)', borderRadius: '8px' }} />
                            <Bar dataKey={graphType === 'Histogram' ? 'count' : 'y'} fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                );
            case 'Line':
                return (
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                            <XAxis dataKey="x" angle={-45} textAnchor="end" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                            <YAxis tick={{ fill: 'var(--text-muted)' }} />
                            <RechartsTooltip contentStyle={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--border-color)' }} />
                            <Line type="monotone" dataKey="y" stroke="var(--primary-color)" strokeWidth={3} dot={{ r: 4, fill: "var(--primary-color)" }} />
                        </LineChart>
                    </ResponsiveContainer>
                );
            case 'Scatter':
                return (
                    <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                            <XAxis type="number" dataKey="x" name={xColumn} tick={{ fill: 'var(--text-muted)' }} />
                            <YAxis type="number" dataKey="y" name={yColumn} tick={{ fill: 'var(--text-muted)' }} />
                            <ZAxis range={[60, 60]} />
                            <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: 'var(--card-bg)' }} />
                            <Scatter name={groupBy ? "Grouped" : "Data"} data={data} fill="var(--primary-color)" shape="circle" />
                        </ScatterChart>
                    </ResponsiveContainer>
                );
            case 'Boxplot':
            case 'Heatmap':
                return <div className="flex items-center justify-center h-full text-muted">Advanced {graphType} rendered via Recharts coming in next patch!</div>;
            default:
                return null;
        }
    };

    return (
        <div className="page-container flex h-[calc(100vh-60px)] gap-6 p-6">

            {/* Left Controls Panel */}
            <div className="w-80 flex-shrink-0 flex flex-col gap-6">
                <div className="card full-width">
                    <div className="card-header pb-2">
                        <h3 className="card-title"><Filter className="inline-icon" /> EDA Controls</h3>
                    </div>
                    <div className="card-content p-4 flex flex-col gap-4">

                        <div className="form-group">
                            <label className="text-xs font-semibold mb-1 block">Graph Type</label>
                            <select className="w-full p-2 rounded border dropdown-input" value={graphType} onChange={e => setGraphType(e.target.value)}>
                                <option value="Bar">Bar Chart</option>
                                <option value="Line">Line Plot</option>
                                <option value="Scatter">Scatter Plot</option>
                                <option value="Histogram">Histogram</option>
                                <option value="Boxplot">Boxplot (Distribution)</option>
                                <option value="Heatmap">Heatmap (Correlation)</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="text-xs font-semibold mb-1 block">X-Axis Column</label>
                            <select className="w-full p-2 rounded border dropdown-input" value={xColumn} onChange={e => setXColumn(e.target.value)}>
                                {columns.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="text-xs font-semibold mb-1 block flex justify-between">
                                Y-Axis Column
                                {(graphType === 'Histogram' || graphType === 'Heatmap') && <span className="text-[10px] text-orange-500 font-normal">Not Required</span>}
                            </label>
                            <select
                                className="w-full p-2 rounded border dropdown-input"
                                value={yColumn}
                                onChange={e => setYColumn(e.target.value)}
                                disabled={graphType === 'Histogram' || graphType === 'Heatmap'}
                            >
                                <option value="">-- Auto/None --</option>
                                {numericCols.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>

                        {(graphType === 'Bar' || graphType === 'Line') && (
                            <div className="form-group">
                                <label className="text-xs font-semibold mb-1 block">Y-Axis Aggregation</label>
                                <select className="w-full p-2 rounded border dropdown-input" value={aggregation} onChange={e => setAggregation(e.target.value)}>
                                    <option value="mean">Mean (Average)</option>
                                    <option value="median">Median (50th %)</option>
                                    <option value="sum">Sum</option>
                                    <option value="count">Count Occurrences</option>
                                </select>
                            </div>
                        )}

                        <button
                            className="btn-primary w-full mt-2 flex items-center justify-center gap-2"
                            onClick={handleGenerate}
                            disabled={isComputing}
                        >
                            {isComputing ? <Loader2 size={16} className="spin" /> : <BarChart2 size={16} />}
                            {isComputing ? 'Computing Engine...' : 'Generate Chart'}
                        </button>
                    </div>
                </div>

                {errorMsg && (
                    <div className="alert-card error text-sm">
                        <AlertCircle size={14} />
                        <span className="font-semibold block mb-1">Engine Rejection</span>
                        {errorMsg}
                    </div>
                )}

                {/* Mathematical Descriptives Widget */}
                {results?.summary_statistics && (
                    <div className="card full-width bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800">
                        <div className="card-header pb-2 border-b border-emerald-100 dark:border-emerald-800/30">
                            <h3 className="card-title text-emerald-800 dark:text-emerald-400">Descriptive Maths</h3>
                        </div>
                        <div className="card-content p-4 text-sm grid grid-cols-2 gap-4">
                            <div>
                                <span className="text-xs text-muted block">Mean</span>
                                <strong className="text-emerald-700 dark:text-emerald-300">
                                    {results.summary_statistics.mean?.toFixed(2) || 'N/A'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-xs text-muted block">Median</span>
                                <strong className="text-emerald-700 dark:text-emerald-300">
                                    {results.summary_statistics.median?.toFixed(2) || 'N/A'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-xs text-muted block">Std. Dev</span>
                                <strong className="text-emerald-700 dark:text-emerald-300">
                                    {results.summary_statistics.stdev?.toFixed(2) || 'N/A'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-xs text-muted block">Skewness</span>
                                <strong className={`text-emerald-700 dark:text-emerald-300 ${Math.abs(results.summary_statistics.skewness) > 1.5 ? 'text-orange-500 font-bold' : ''}`}>
                                    {results.summary_statistics.skewness?.toFixed(2) || 'N/A'}
                                </strong>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Right Charting Canvas */}
            <div className="flex-1 flex flex-col gap-6 overflow-hidden">
                <div className="card full-width flex-1 flex flex-col">
                    <div className="card-header pb-2 flex-between">
                        <h3 className="card-title"><Activity className="inline-icon" /> EDA Studio Canvas</h3>
                    </div>
                    <div className="card-content p-4 flex-1 flex flex-col items-center justify-center min-h-[400px]">
                        {!results && !isComputing ? (
                            <div className="text-center max-w-sm">
                                <Activity size={48} className="mx-auto mb-4 text-gray-300 dark:text-gray-700" />
                                <h4 className="font-semibold text-lg mb-2">Configure Analysis</h4>
                                <p className="text-muted text-sm">Select a graph type and strict column pairings to query the Backend Intelligence Engine.</p>
                            </div>
                        ) : isComputing ? (
                            <div className="w-full max-w-md flex flex-col gap-4 text-center">
                                <Loader2 size={40} className="spin mx-auto text-[var(--accent-main)]" />
                                <h4 className="font-semibold text-[var(--text-main)]">Crunching Dataset...</h4>
                                <div className="w-full bg-[var(--border-color)] rounded-full h-3 overflow-hidden shadow-inner">
                                    <div
                                        className="bg-gradient-to-r from-[var(--accent-main)] to-[var(--accent-dark)] h-full transition-all duration-500 ease-out"
                                        style={{ width: `${progress}%` }}
                                    ></div>
                                </div>
                                <span className="text-xs font-mono text-[var(--text-muted)]">{progress}% Complete</span>
                            </div>
                        ) : (
                            renderChart()
                        )}
                    </div>
                </div>

                {/* Structured Natural Language Insight Banner */}
                {results?.insight && (
                    <div className="card full-width border-l-4 border-l-primary p-4 shrink-0 bg-gradient-to-r from-[var(--bg-color)] to-[var(--card-bg)] shadow-md">
                        <h4 className="font-semibold mb-1 flex items-center gap-2">
                            <Activity size={16} className="text-primary" /> Autonomous Insight
                        </h4>
                        <p className="text-sm leading-relaxed">{results.insight}</p>
                    </div>
                )}
            </div>

        </div>
    );
};

export default EDAStudio;
