import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import './Sidebar.css';
import { LayoutDashboard, UploadCloud, LineChart, BrainCircuit, Lightbulb, Database, Activity, UserRound, LogOut, Moon, Sun, ShieldAlert } from 'lucide-react';

const Sidebar = () => {
    const { logout, user } = useAuth();
    const { theme, toggleTheme } = useTheme();

    return (
        <aside className="sidebar">
            <div className="sidebar-brand">
                <div className="brand-logo">
                    <img src="/ada-logo.png" alt="ADA Logo" />
                </div>
                <h2>Autonomous<br />Data Analyst</h2>
            </div>

            <nav className="sidebar-nav">
                <ul>
                    <li>
                        <NavLink to="/" className={({ isActive }) => isActive ? "active" : ""} end>
                            <LayoutDashboard size={20} strokeWidth={1.5} /> Dashboard
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/upload" className={({ isActive }) => isActive ? "active" : ""}>
                            <UploadCloud size={20} strokeWidth={1.5} /> Upload Data
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/analysis" className={({ isActive }) => isActive ? "active" : ""}>
                            <LineChart size={20} strokeWidth={1.5} /> Analysis
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/anomaly" className={({ isActive }) => isActive ? "active" : ""}>
                            <ShieldAlert size={20} strokeWidth={1.5} /> Anomalies
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/intelligence" className={({ isActive }) => isActive ? "active" : ""}>
                            <BrainCircuit size={20} strokeWidth={1.5} /> Intelligence
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/insights" className={({ isActive }) => isActive ? "active" : ""}>
                            <Lightbulb size={20} strokeWidth={1.5} /> Insights
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/preprocessing" className={({ isActive }) => isActive ? "active" : ""}>
                            <Database size={20} strokeWidth={1.5} /> Preprocessing
                        </NavLink>
                    </li>
                    <li>
                        <NavLink to="/eda" className={({ isActive }) => isActive ? "active" : ""}>
                            <Activity size={20} strokeWidth={1.5} /> EDA Studio
                        </NavLink>
                    </li>
                </ul>
            </nav>

            <div className="sidebar-bottom-nav">
                <ul>
                    <li>
                        <NavLink to="/profile" className={({ isActive }) => isActive ? "active" : ""}>
                            <UserRound size={20} strokeWidth={1.5} /> Profile
                        </NavLink>
                    </li>
                    <li onClick={toggleTheme}>
                        {theme === 'dark' ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}
                        {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                    </li>
                    <li onClick={logout}>
                        <LogOut size={20} strokeWidth={1.5} /> Logout
                    </li>
                </ul>
            </div>

            <div className="sidebar-footer">
                <div className="status-indicator" style={{ marginBottom: '0.25rem' }}>
                    <span className="dot online"></span>
                    <span>System Online</span>
                </div>
                {user && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Logged in as {user.name}</div>}
            </div>
        </aside>
    );
};

export default Sidebar;
