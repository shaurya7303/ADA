import React, { useState } from 'react';
import { useData } from '../contexts/DataContext';
import { Navigate } from 'react-router-dom';
import { Settings2, Play, Database, FileOutput, Loader2, ListTree, CheckCircle2, Download } from 'lucide-react';
import './Pages.css';

const Preprocessing = () => {
    const { dataset, metadata } = useData();
    const [targetVar, setTargetVar] = useState('');
    const [topK, setTopK] = useState(10);
    const [engineerFeatures, setEngineerFeatures] = useState(false);

    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState(0);
    const [result, setResult] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);

    if (!dataset) {
        return <Navigate to="/upload" replace />;
    }

    const { columns } = metadata;

    const handleRunPipeline = async () => {
        setIsProcessing(true);
        setProgress(0);
        setErrorMsg(null);
        setResult(null);

        try {
            // 1. Start Background Task
            const startResponse = await fetch('/api/tasks/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'preprocess',
                    payload: {
                        dataset,
                        config: {
                            targetColumn: targetVar || null,
                            topK: parseInt(topK) || 10,
                            engineerFeatures
                        }
                    }
                })
            });

            const startData = await startResponse.json();

            if (!startResponse.ok) {
                throw new Error(startData.error || 'Failed to start preprocessing pipeline');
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

                        setResult(resultData);
                        setIsProcessing(false);
                    } else if (statusData.status === 'failed') {
                        clearInterval(pollInterval);
                        throw new Error(statusData.error || 'Pipeline failed during processing');
                    }
                } catch (err) {
                    clearInterval(pollInterval);
                    setErrorMsg(err.message);
                    setIsProcessing(false);
                }
            }, 1000); // Poll every 1 second

        } catch (err) {
            setErrorMsg(err.message);
            setIsProcessing(false);
        }
    };

    const handleDownloadCSV = () => {
        if (!result || !result.data || !result.features) return;

        const headers = result.features.join(',');
        const rows = result.data.map(row =>
            result.features.map(feat => {
                let val = row[feat];
                if (typeof val === 'string' && val.includes(',')) return `"${val}"`;
                return val;
            }).join(',')
        );

        const csvContent = [headers, ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'ADA_Preprocessed_Dataset.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="page-container flex h-[calc(100vh-60px)] gap-6 p-6">

            {/* Left Controls Panel */}
            <div className="w-80 flex-shrink-0 flex flex-col gap-6">
                <div className="card full-width">
                    <div className="card-header pb-2">
                        <h3 className="card-title"><Settings2 className="inline-icon" /> Pipeline Config</h3>
                    </div>
                    <div className="card-content p-4 flex flex-col gap-4">

                        <div className="form-group">
                            <label className="text-xs font-semibold mb-1 block">Target Variable (For Selection)</label>
                            <select
                                className="w-full p-2 rounded border dropdown-input"
                                value={targetVar}
                                onChange={e => setTargetVar(e.target.value)}
                            >
                                <option value="">-- Unsupervised Pipeline --</option>
                                {columns.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="text-xs font-semibold mb-1 block">Max Retained Features</label>
                            <input
                                type="number"
                                className="w-full p-2 rounded border outline-none"
                                value={topK}
                                onChange={e => setTopK(e.target.value)}
                                min="1"
                                max="100"
                            />
                        </div>

                        <div className="form-group flex items-center gap-2 mt-2">
                            <input
                                type="checkbox"
                                id="engineer_chk"
                                checked={engineerFeatures}
                                onChange={e => setEngineerFeatures(e.target.checked)}
                            />
                            <label htmlFor="engineer_chk" className="text-sm cursor-pointer select-none">
                                Enable Feature Engineering (Degree=2)
                            </label>
                        </div>

                        <button
                            className="btn-primary w-full mt-4 flex items-center justify-center gap-2"
                            onClick={handleRunPipeline}
                            disabled={isProcessing}
                        >
                            {isProcessing ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
                            {isProcessing ? 'Executing Pipeline...' : 'Run Transformations'}
                        </button>

                        <button
                            className="btn-secondary w-full mt-2 flex items-center justify-center gap-2 border bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                            onClick={handleDownloadCSV}
                            disabled={!result || isProcessing}
                        >
                            <Download size={16} />
                            Download CSV
                        </button>
                    </div>
                </div>

                {errorMsg && (
                    <div className="alert-card error text-sm">
                        <strong className="block mb-1">Engine Rejection</strong>
                        {errorMsg}
                    </div>
                )}
            </div>

            {/* Right Output Panel */}
            <div className="flex-1 flex flex-col gap-6 overflow-y-auto">
                <div className="card full-width flex-1">
                    <div className="card-header pb-2 flex-between">
                        <h3 className="card-title"><ListTree className="inline-icon" /> Transformation Log</h3>
                    </div>

                    <div className="card-content p-6">
                        {!result && !isProcessing ? (
                            <div className="text-center text-muted max-w-sm mx-auto mt-20">
                                <Database size={48} className="mx-auto mb-4 opacity-50" />
                                <h4 className="font-semibold text-lg mb-2">Awaiting Configuration</h4>
                                <p className="text-sm">Select your strict Pipeline configuration controls on the left to begin cleaning and transforming your dataset.</p>
                            </div>
                        ) : isProcessing ? (
                            <div className="text-center max-w-md mx-auto mt-20 flex flex-col gap-4">
                                <Loader2 size={40} className="spin mx-auto text-[var(--accent-main)]" />
                                <h4 className="font-semibold text-[var(--text-main)]">Executing Transformers...</h4>
                                <div className="w-full bg-[var(--border-color)] rounded-full h-3 overflow-hidden shadow-inner">
                                    <div
                                        className="bg-gradient-to-r from-[var(--accent-main)] to-emerald-500 h-full transition-all duration-500 ease-out"
                                        style={{ width: `${progress}%` }}
                                    ></div>
                                </div>
                                <span className="text-xs font-mono text-[var(--text-muted)]">{progress}% Complete</span>
                            </div>
                        ) : result ? (
                            <div className="flex flex-col gap-8">

                                {/* Structural Transformation Steps */}
                                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent">
                                    {result.log.map((entry, idx) => (
                                        <div key={idx} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                                            {/* Icon */}
                                            <div className="flex items-center justify-center w-6 h-6 rounded-full border border-white bg-slate-300 group-[.is-active]:bg-emerald-500 text-slate-500 group-[.is-active]:text-emerald-50 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
                                                <CheckCircle2 size={14} />
                                            </div>
                                            {/* Text */}
                                            <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded border border-slate-200 bg-white shadow-sm dark:bg-slate-800 dark:border-slate-700">
                                                <div className="flex items-center justify-between space-x-2 mb-1">
                                                    <div className="font-bold text-slate-900 dark:text-slate-200 text-xs">
                                                        {entry.stage}: {entry.action}
                                                    </div>
                                                </div>
                                                <div className="text-slate-500 dark:text-slate-400 text-sm">{entry.details}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Cleaned Matrix Info */}
                                <div className="p-4 bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                                    <h4 className="font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-2 mb-2">
                                        <FileOutput size={18} /> Preprocessing Complete
                                    </h4>
                                    <p className="text-emerald-700 dark:text-emerald-300 text-sm mb-4">
                                        The dataset has been strictly sanitized and mathematically transformed into a continuous matrix.
                                    </p>
                                    <div className="flex gap-8 text-sm">
                                        <div>
                                            <span className="text-muted block text-xs">Dimensions</span>
                                            <strong>{result.data.length} Rows × {result.features.length} Features</strong>
                                        </div>
                                        <div>
                                            <span className="text-muted block text-xs">Target Safety</span>
                                            <strong>{targetVar ? 'Leakage Protected' : 'Unsupervised'}</strong>
                                        </div>
                                    </div>
                                </div>

                                {/* Data Preview Matrix */}
                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <h4 className="font-semibold text-sm">Transformed Dimensional Head (Top 5)</h4>
                                    </div>
                                    <div className="overflow-x-auto rounded border border-[var(--border-color)]">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                            <thead className="bg-[var(--card-bg)] text-muted">
                                                <tr>
                                                    {result.features.map(feat => (
                                                        <th key={feat} className="p-3 font-semibold text-xs border-b">{feat}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {result.data.slice(0, 5).map((row, i) => (
                                                    <tr key={i} className="border-b last:border-0 hover:bg-[var(--bg-color)] transition-colors">
                                                        {result.features.map(feat => (
                                                            <td key={feat} className="p-3">{typeof row[feat] === 'number' ? row[feat].toFixed(4) : row[feat]}</td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Preprocessing;
