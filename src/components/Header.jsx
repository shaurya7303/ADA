import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import './Header.css';
import { Search, User, Database, Target, Lightbulb, LineChart } from 'lucide-react';

const Header = () => {
    const { user } = useAuth();
    const { dataset, metadata, analysisResults } = useData();
    const navigate = useNavigate();

    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const searchRef = useRef(null);

    // Global click listener to close dropdown
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (searchRef.current && !searchRef.current.contains(event.target)) {
                setIsSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Perform Search Logic
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }

        const query = searchQuery.toLowerCase();
        const results = [];

        // 1. Search Application Pages
        const pages = [
            { title: 'Dashboard', icon: <Database size={14} />, path: '/' },
            { title: 'Upload Data', icon: <Database size={14} />, path: '/upload' },
            { title: 'Analysis & Data View', icon: <LineChart size={14} />, path: '/analysis' },
            { title: 'Intelligence & Models', icon: <Target size={14} />, path: '/intelligence' },
            { title: 'Insights & Explanations', icon: <Lightbulb size={14} />, path: '/insights' }
        ];

        pages.forEach(p => {
            if (p.title.toLowerCase().includes(query)) {
                results.push({ ...p, type: 'Page' });
            }
        });

        // 2. Search Dataset Columns (if data is loaded)
        if (metadata && metadata.dataTypes) {
            Object.keys(metadata.dataTypes).forEach(col => {
                if (col.toLowerCase().includes(query)) {
                    results.push({
                        title: col,
                        type: `Column (${metadata.dataTypes[col]})`,
                        icon: <LineChart size={14} />,
                        path: '/analysis'
                    });
                }
            });
        }

        // 3. Search Model Results (if trained)
        if (analysisResults && analysisResults.modelResults) {
            const trg = analysisResults.modelResults.target.toLowerCase();
            const typ = analysisResults.modelResults.type.toLowerCase();
            if (trg.includes(query) || typ.includes(query) || 'model'.includes(query)) {
                results.push({
                    title: `Model targeting ${analysisResults.modelResults.target}`,
                    type: `AI Model (${analysisResults.modelResults.type})`,
                    icon: <Target size={14} />,
                    path: '/intelligence'
                });
            }
        }

        setSearchResults(results.slice(0, 8)); // Top 8 results max
    }, [searchQuery, metadata, analysisResults]);

    const handleSearchClick = (path) => {
        setIsSearchOpen(false);
        setSearchQuery('');
        navigate(path);
    };

    return (
        <header className="header">
            <div className="header-search-container" ref={searchRef}>
                <div className={`header-search ${isSearchOpen ? 'active' : ''}`}>
                    <Search size={18} className="search-icon" />
                    <input
                        type="text"
                        placeholder="Search datasets, models, or insights..."
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setIsSearchOpen(true);
                        }}
                        onFocus={() => { if (searchQuery) setIsSearchOpen(true) }}
                    />
                </div>

                {isSearchOpen && searchResults.length > 0 && (
                    <div className="search-dropdown">
                        {searchResults.map((result, idx) => (
                            <div
                                key={idx}
                                className="search-result-item"
                                onClick={() => handleSearchClick(result.path)}
                            >
                                <div className="search-result-icon">{result.icon}</div>
                                <div className="search-result-content">
                                    <div className="search-result-title">{result.title}</div>
                                    <div className="search-result-type">{result.type}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {isSearchOpen && searchQuery && searchResults.length === 0 && (
                    <div className="search-dropdown p-4 text-center text-sm text-gray-500">
                        No results found for "{searchQuery}"
                    </div>
                )}
            </div>

            <div className="header-actions">
                <div className="user-profile" onClick={() => navigate('/profile')} style={{ cursor: 'pointer' }}>
                    <div className="avatar" style={{ overflow: 'hidden' }}>
                        {user?.avatar ? (
                            <img src={user.avatar} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                            <User size={20} />
                        )}
                    </div>
                    <div className="user-info">
                        <span className="user-name">{user ? user.name : 'Data Scientist'}</span>
                        <span className="user-role">Admin</span>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Header;
