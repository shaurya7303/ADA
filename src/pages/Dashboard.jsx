import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { LayoutDashboard, Database, Activity, Target } from 'lucide-react';
import './Pages.css';

const Dashboard = () => {
    const { dataset, metadata, analysisResults } = useData();
    const navigate = useNavigate();

    if (!dataset) {
        return (
            <div className="page-container empty-state-page">
                <div className="empty-state-card">
                    <Database size={48} className="empty-icon" />
                    <h2>No Data Available</h2>
                    <p>Upload a dataset to start generating insights.</p>
                    <button className="btn-primary" onClick={() => navigate('/upload')}>
                        Go to Upload
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h2><LayoutDashboard className="inline-icon" /> Platform Dashboard</h2>
                <p>High-level overview of your loaded dataset.</p>
            </div>

            <div className="kpi-grid">
                <div className="kpi-card">
                    <div className="kpi-title">Total Records</div>
                    <div className="kpi-value">{metadata.rowCount.toLocaleString()}</div>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">Total Features</div>
                    <div className="kpi-value">{metadata.colCount}</div>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">Numeric Features</div>
                    <div className="kpi-value">
                        {Object.values(metadata.dataTypes).filter(t => t === 'numeric').length}
                    </div>
                </div>
                <div className="kpi-card">
                    <div className="kpi-title">Categorical Features</div>
                    <div className="kpi-value">
                        {Object.values(metadata.dataTypes).filter(t => t === 'categorical').length}
                    </div>
                </div>
            </div>

            {analysisResults && analysisResults.modelResults && (
                <div className="dashboard-section mt-6">
                    <h3><Target className="inline-icon" /> Active Predictive Model</h3>
                    <div className="model-summary-card">
                        <div className="model-metric">
                            <span className="metric-label">Target Variable</span>
                            <span className="metric-data">{analysisResults.modelResults.target}</span>
                        </div>
                        <div className="model-metric">
                            <span className="metric-label">Model Type</span>
                            <span className="metric-data">Random Forest {analysisResults.modelResults.type}</span>
                        </div>
                        <div className="model-metric">
                            <span className="metric-label">{analysisResults.modelResults.metric.name}</span>
                            <span className="metric-data highlight">
                                {analysisResults.modelResults.type === 'Classification'
                                    ? `${(analysisResults.modelResults.metric.value * 100).toFixed(1)}%`
                                    : analysisResults.modelResults.metric.value.toFixed(3)}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {analysisResults && analysisResults.anomalies && analysisResults.anomalies.length > 0 && (
                <div className="dashboard-section mt-6">
                    <h3><Activity className="inline-icon" /> System Alerts</h3>
                    <div className="alert-card warning">
                        <strong>Anomaly Detected:</strong> {analysisResults.anomalies.length} outliers discovered during isolation forest analysis. View the Insights page for details.
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
