import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { DataProvider } from './contexts/DataContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import UploadData from './pages/UploadData';
import Analysis from './pages/Analysis';
import Intelligence from './pages/Intelligence';
import Insights from './pages/Insights';
import Profile from './pages/Profile';
import EDAStudio from './pages/EDAStudio';
import Preprocessing from './pages/Preprocessing';
import AnomalyDashboard from './pages/AnomalyDashboard';
import Login from './pages/Login';
import Register from './pages/Register';

const ProtectedRoute = ({ children }) => {
    const { user, isLoading } = useAuth();

    if (isLoading) {
        return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading...</div>;
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    return children;
};

const AppRoutes = () => {
    return (
        <ThemeProvider>
            <AuthProvider>
                <DataProvider>
                    <BrowserRouter>
                        <Routes>
                            {/* Public Routes */}
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />

                            {/* Protected Routes directly rendering Layout */}
                            <Route path="/" element={
                                <ProtectedRoute>
                                    <Layout />
                                </ProtectedRoute>
                            }>
                                {/* Layout Outlet renders these matching routes inside the main area */}
                                <Route index element={<Dashboard />} />
                                <Route path="upload" element={<UploadData />} />
                                <Route path="analysis" element={<Analysis />} />
                                <Route path="intelligence" element={<Intelligence />} />
                                <Route path="anomaly" element={<AnomalyDashboard />} />
                                <Route path="insights" element={<Insights />} />
                                <Route path="profile" element={<Profile />} />
                                <Route path="preprocessing" element={<Preprocessing />} />
                                <Route path="eda" element={<EDAStudio />} />
                            </Route>

                            {/* Catch all */}
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </BrowserRouter>
                </DataProvider>
            </AuthProvider>
        </ThemeProvider>
    );
};

export default AppRoutes;
