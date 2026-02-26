import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { UploadCloud, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import './Pages.css';

const UploadData = () => {
    const { setAnalysisData } = useData();
    const navigate = useNavigate();

    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState("Cleaning, encoding, and computing models...");
    const [errorMsg, setErrorMsg] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    const fileInputRef = useRef(null);

    const processFile = async (file) => {
        if (!file) return;

        if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
            setErrorMsg("Please upload a valid CSV file.");
            return;
        }

        setIsLoading(true);
        setErrorMsg(null);
        setSuccessMsg(null);

        // Instantiate Web Worker dynamically with Vite
        const worker = new Worker(new URL('../pipeline/dataWorker.js', import.meta.url), { type: 'module' });

        worker.onmessage = (e) => {
            const data = e.data;

            if (data.status) {
                setLoadingMessage(data.status);
                return;
            }

            if (data.error) {
                console.error("Worker Error:", data.error);
                setErrorMsg(data.error);
                setIsLoading(false);
                worker.terminate();
                return;
            }

            if (data.success) {
                // Save to global context
                setAnalysisData(data.cleanedData, data.metadata, data.analysisResults);

                setSuccessMsg("Dataset loaded successfully!");

                // Redirect to Analysis page after brief delay
                setTimeout(() => {
                    setIsLoading(false);
                    navigate('/analysis');
                }, 1000);

                worker.terminate();
            }
        };

        worker.onerror = (err) => {
            console.error("Fatal Worker Error:", err);
            setErrorMsg("A fatal error occurred computing models. Please try a simpler file.");
            setIsLoading(false);
            worker.terminate();
        };

        // Pass the file down to the designated background thread
        worker.postMessage({ file });
    };

    const handleFileUpload = (event) => {
        processFile(event.target.files[0]);
    };

    const handleDragOver = (e) => e.preventDefault();
    const handleDrop = (e) => {
        e.preventDefault();
        processFile(e.dataTransfer.files[0]);
    };

    return (
        <div className="page-container">
            <div className="page-header">
                <h2><UploadCloud className="inline-icon" /> Upload Dataset</h2>
                <p>Import your CSV files for automated cleaning and analysis.</p>
            </div>

            {errorMsg && (
                <div className="alert-card error mb-4">
                    <AlertCircle size={18} /> {errorMsg}
                </div>
            )}

            {successMsg && (
                <div className="alert-card success mb-4">
                    <CheckCircle size={18} /> {successMsg} Redirecting...
                </div>
            )}

            <div
                className={`upload-zone ${isLoading ? 'loading' : ''}`}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => !isLoading && fileInputRef.current?.click()}
            >
                {isLoading ? (
                    <div className="upload-content">
                        <Loader2 size={48} className="upload-icon spin" />
                        <h3>Processing Data...</h3>
                        <p>{loadingMessage}</p>
                    </div>
                ) : (
                    <div className="upload-content">
                        <UploadCloud size={48} className="upload-icon" />
                        <h3>Drag & Drop your CSV file here</h3>
                        <p>or click to browse from your computer</p>
                        <ul className="upload-limits">
                            <li><CheckCircle size={14} /> Maximum size: 50MB</li>
                            <li><CheckCircle size={14} /> CSV format only</li>
                            <li><CheckCircle size={14} /> Automatic missing value imputation</li>
                        </ul>
                    </div>
                )}
                <input
                    type="file"
                    accept=".csv"
                    style={{ display: 'none' }}
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    disabled={isLoading}
                />
            </div>
        </div>
    );
};

export default UploadData;
