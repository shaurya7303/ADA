import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { BrainCircuit, Target, Activity, Play, Loader2, History, RotateCcw } from 'lucide-react';
import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, Cell } from 'recharts';
import { runAnalysis } from '../pipeline/orchestrator';
import './Pages.css';

const Intelligence = () => {
    const { dataset, metadata, analysisResults, setAnalysisData } = useData();
    const [targetVar, setTargetVar] = useState('auto');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [experimentHistory, setExperimentHistory] = useState([]);
    const [showHistory, setShowHistory] = useState(false);

    React.useEffect(() => {
        // Fetch experiment history on mount
        fetch('/api/experiments')
            .then(res => res.json())
            .then(data => {
                if (data.experiments) setExperimentHistory(data.experiments);
            })
            .catch(err => console.error("Error fetching experiments:", err));
    }, []);

    if (!dataset) {
        return <Navigate to="/upload" replace />;
    }

    const { correlationMatrix, modelResults } = analysisResults;
    const numericColumns = Object.keys(metadata.dataTypes).filter(c => metadata.dataTypes[c] === 'numeric');

    const handleRunAnalysis = () => {
        setIsAnalyzing(true);

        const worker = new Worker(new URL('../pipeline/dataWorker.js', import.meta.url), { type: 'module' });

        worker.onmessage = (e) => {
            const data = e.data;
            if (data.status) return; // ignore status messages for now

            if (data.error) {
                console.error("Worker Error:", data.error);
                setIsAnalyzing(false);
                worker.terminate();
                return;
            }

            if (data.success) {
                const updatedResults = { ...analysisResults, modelResults: data.modelResults };
                setAnalysisData(dataset, metadata, updatedResults);
                setIsAnalyzing(false);
                worker.terminate();

                // Push experiment to Backend
                fetch('/api/experiments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        targetVariable: data.modelResults.target,
                        bestModel: data.modelResults.bestModelName,
                        modelType: data.modelResults.type,
                        metrics: data.modelResults.metric,
                        metadata: { rows: metadata.rowCount, features: metadata.featureCount },
                        explanation: data.modelResults.featureImportance
                    })
                })
                    .then(() => fetch('/api/experiments'))
                    .then(res => res.json())
                    .then(d => { if (d.experiments) setExperimentHistory(d.experiments); })
                    .catch(err => console.error("Experiment Tracking Error:", err));
            }
        };

        const target = targetVar === 'auto' ? null : targetVar;
        worker.postMessage({ action: 'TRAIN', dataset, metadata, target });
    };

    // Flatten correlation matrix for Recharts ScatterPlot
    const heatmapData = [];
    if (correlationMatrix && correlationMatrix.length > 0) {
        const cols = correlationMatrix.map(row => row.name);
        for (let i = 0; i < correlationMatrix.length; i++) {
            for (let j = 0; j < cols.length; j++) {
                heatmapData.push({
                    x: i,
                    y: j,
                    z: Math.abs(correlationMatrix[i][cols[j]]),
                    value: correlationMatrix[i][cols[j]],
                    xName: correlationMatrix[i].name,
                    yName: cols[j]
                });
            }
        }
    }

    const getCorrelationColor = (value) => {
        if (value > 0.8) return '#16a34a'; // strong positive
        if (value > 0.3) return '#86efac'; // weak positive
        if (value < -0.8) return '#dc2626'; // strong negative
        if (value < -0.3) return '#fca5a5'; // weak negative
        return 'var(--border-color)'; // neutral
    };

    const CustomTooltip = ({ active, payload }) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload;
            return (
                <div className="custom-tooltip" style={{ backgroundColor: 'var(--card-bg)', padding: '10px', border: '1px solid var(--border-color)' }}>
                    <p className="font-semibold">{`${data.xName} & ${data.yName}`}</p>
                    <p className="text-sm">Correlation: {data.value.toFixed(2)}</p>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="page-container">
            <div className="page-header">
                <h2><BrainCircuit className="inline-icon" /> Intelligence Hub</h2>
                <p>Advanced correlation matrices and automated machine learning operations.</p>
            </div>

            <div className="card full-width mb-6">
                <div className="card-header pb-2 flex-between">
                    <h3 className="card-title"><Target className="inline-icon" /> Predictive Modeling</h3>
                </div>
                <div className="card-content p-4">
                    <p className="text-muted mb-4">Select a target variable to automatically run an AutoML tournament across candidate algorithms.</p>
                    <div className="flex gap-4 items-end">
                        <div className="form-group flex-1">
                            <label className="text-xs font-semibold mb-1 block">Target Variable</label>
                            <select
                                className="w-full p-2 rounded border"
                                value={targetVar}
                                onChange={(e) => setTargetVar(e.target.value)}
                            >
                                <option value="auto">Auto-detect Target</option>
                                {numericColumns.map(col => (
                                    <option key={col} value={col}>{col} (Predict)</option>
                                ))}
                            </select>
                        </div>
                        <button
                            className="btn-primary flex items-center gap-2"
                            onClick={handleRunAnalysis}
                            disabled={isAnalyzing}
                        >
                            {isAnalyzing ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
                            {isAnalyzing ? 'Training Model...' : 'Train Model'}
                        </button>
                        <button
                            className="bg-[var(--bg-color)] border border-[var(--border-color)] text-[var(--text-main)] px-4 py-2 rounded font-semibold hover:border-[var(--accent-main)] flex items-center gap-2 transition-colors h-[42px]"
                            onClick={() => setShowHistory(!showHistory)}
                        >
                            <History size={16} /> History
                        </button>
                    </div>

                    {showHistory && (
                        <div className="mt-6 p-4 border border-[var(--border-color)] bg-[var(--bg-color)] rounded-lg shadow-inner">
                            <h4 className="font-semibold mb-4 flex items-center gap-2">
                                <History size={18} className="text-[var(--accent-main)]" />
                                Experiment Tracking Log (SQLite)
                            </h4>
                            {experimentHistory.length === 0 ? (
                                <p className="text-sm text-muted">No previous experiments found. Run a tournament to start logging!</p>
                            ) : (
                                <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                                    {experimentHistory.map(exp => {
                                        let metricDisplay = 'N/A';
                                        if (exp.metrics_json?.value) {
                                            metricDisplay = exp.model_type === 'Classification'
                                                ? `${(exp.metrics_json.value * 100).toFixed(1)}%`
                                                : exp.metrics_json.value.toFixed(3);
                                        }

                                        return (
                                            <div key={exp.id} className="flex-between p-3 border border-[var(--border-color)] bg-[var(--card-bg)] rounded hover:border-[var(--accent-light)] transition-colors group">
                                                <div>
                                                    <div className="font-medium text-sm text-[var(--text-main)]">Target: {exp.target_variable}</div>
                                                    <div className="text-xs text-muted mt-1 flex items-center gap-3">
                                                        <span>{new Date(exp.timestamp).toLocaleString()}</span>
                                                        <span className="px-2 bg-[var(--bg-color)] border border-[var(--border-color)] rounded text-xs">{exp.best_model}</span>
                                                        <span>{exp.metrics_json?.name || 'Metric'}: {metricDisplay}</span>
                                                    </div>
                                                </div>
                                                <button
                                                    className="text-xs flex items-center gap-1 bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 px-3 py-1.5 rounded border border-purple-200 dark:border-purple-800 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap"
                                                    title="Reload Historical Run into Main View"
                                                    onClick={() => {
                                                        const reconstructedModelResults = {
                                                            target: exp.target_variable,
                                                            bestModelName: exp.best_model,
                                                            type: exp.model_type,
                                                            metric: exp.metrics_json,
                                                            featureImportance: exp.explanation_json,
                                                            isHistoricalReplay: true
                                                        };
                                                        setAnalysisData(dataset, metadata, { ...analysisResults, modelResults: reconstructedModelResults });
                                                    }}
                                                >
                                                    <RotateCcw size={14} /> Reload Run
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {modelResults && (
                        <div className="mt-6 p-4 bg-gray-50 border rounded-lg dark:bg-gray-800 dark:border-gray-700">
                            <h4 className="font-semibold mb-2 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    AutoML Results: {modelResults.target}
                                    {modelResults.isHistoricalReplay && (
                                        <span className="text-xs bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800">Historical Replay</span>
                                    )}
                                </div>
                                <span className="text-xs font-normal text-muted bg-[var(--border-color)] px-2 py-1 rounded border">
                                    5-Fold Cross Validation
                                </span>
                            </h4>

                            <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded p-4 mb-4">
                                <h5 className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 mb-2">🏆 Top Performing Model</h5>
                                <div className="flex gap-8">
                                    <div>
                                        <span className="text-xs text-muted block">Algorithm</span>
                                        <strong className="text-lg text-emerald-900 dark:text-emerald-300">{modelResults.bestModelName}</strong>
                                    </div>
                                    <div>
                                        <span className="text-xs text-muted block">{modelResults.metric.name}</span>
                                        <strong className="text-lg text-emerald-600 dark:text-emerald-400">
                                            {modelResults.type === 'Classification' && modelResults.metric.name === 'Accuracy'
                                                ? `${(modelResults.metric.value * 100).toFixed(1)}%`
                                                : modelResults.metric.value.toFixed(3)}
                                        </strong>
                                    </div>
                                    {modelResults.secondaryMetric && (
                                        <div>
                                            <span className="text-xs text-muted block">{modelResults.secondaryMetric.name}</span>
                                            <strong className="text-lg text-emerald-600 dark:text-emerald-400">
                                                {modelResults.type === 'Classification'
                                                    ? `${(modelResults.secondaryMetric.value * 100).toFixed(1)}%`
                                                    : modelResults.secondaryMetric.value.toFixed(3)}
                                            </strong>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col lg:flex-row gap-6">
                                {modelResults.comparison && modelResults.comparison.length > 0 && (
                                    <div className="flex-1">
                                        <h5 className="text-sm font-semibold mb-2 text-muted">Model Comparison</h5>
                                        <div className="overflow-x-auto rounded border border-[var(--border-color)] bg-[var(--card-bg)]">
                                            <table className="w-full text-left text-sm whitespace-nowrap">
                                                <thead className="bg-[var(--bg-color)] text-muted">
                                                    <tr>
                                                        <th className="p-2 font-semibold text-xs border-b">Algorithm</th>
                                                        <th className="p-2 font-semibold text-xs border-b">{modelResults.metric.name}</th>
                                                        {modelResults.secondaryMetric && <th className="p-2 font-semibold text-xs border-b">{modelResults.secondaryMetric.name}</th>}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {modelResults.comparison.map((model, idx) => (
                                                        <tr key={idx} className="border-b last:border-0 hover:bg-[var(--bg-color)] transition-colors">
                                                            <td className="p-2">{model.name} {model.name === modelResults.bestModelName && '🏆'}</td>
                                                            <td className="p-2">
                                                                {modelResults.type === 'Classification'
                                                                    ? `${(model.primaryScore * 100).toFixed(1)}%`
                                                                    : model.primaryScore.toFixed(3)}
                                                            </td>
                                                            {modelResults.secondaryMetric && (
                                                                <td className="p-2">
                                                                    {modelResults.type === 'Classification'
                                                                        ? `${(model.secondaryScore * 100).toFixed(1)}%`
                                                                        : model.secondaryScore.toFixed(3)}
                                                                </td>
                                                            )}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {/* Global Feature Impact Section */}
                                {modelResults.featureImportance && modelResults.featureImportance.length > 0 && (
                                    <div className="flex-1">
                                        <h5 className="text-sm font-semibold mb-2 text-muted">Global Feature Impact (SHAP Proxy)</h5>
                                        <div className="p-4 rounded border border-[var(--border-color)] bg-[var(--card-bg)]">
                                            {modelResults.featureImportance.map((fi, idx) => (
                                                <div key={idx} className="mb-3 last:mb-0">
                                                    <div className="flex-between text-sm mb-1">
                                                        <span className="font-medium text-[var(--text-main)] truncate max-w-[200px]" title={fi.feature}>{fi.feature}</span>
                                                        <span className="text-muted ml-2">{fi.impactPercentage.toFixed(1)}%</span>
                                                    </div>
                                                    <div className="w-full bg-[var(--border-color)] rounded-full h-2 overflow-hidden">
                                                        <div
                                                            className="bg-[var(--accent-main)] h-2 rounded-full"
                                                            style={{ width: `${fi.impactPercentage}%` }}
                                                        ></div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="card full-width">
                <div className="card-header pb-2">
                    <h3 className="card-title"><Activity className="inline-icon" /> Correlation Heatmap</h3>
                </div>
                <div className="card-content p-4" style={{ height: 400 }}>
                    {correlationMatrix && correlationMatrix.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                                <XAxis
                                    type="category"
                                    dataKey="xName"
                                    name="Feature 1"
                                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                                    interval={0}
                                    angle={-45}
                                    textAnchor="end"
                                />
                                <YAxis
                                    type="category"
                                    dataKey="yName"
                                    name="Feature 2"
                                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                                    interval={0}
                                />
                                <ZAxis type="number" dataKey="z" range={[50, 400]} />
                                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<CustomTooltip />} />
                                <Scatter data={heatmapData} shape="circle">
                                    {heatmapData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={getCorrelationColor(entry.value)} />
                                    ))}
                                </Scatter>
                            </ScatterChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex items-center justify-center h-full text-muted">
                            Not enough numeric data for correlation map.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Intelligence;
