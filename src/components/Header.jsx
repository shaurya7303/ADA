import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './Header.css';
import { Search, User } from 'lucide-react';

const Header = () => {
    const { user } = useAuth();
    const navigate = useNavigate();

    return (
        <header className="header">
            <div className="header-search">
                <Search size={18} className="search-icon" />
                <input type="text" placeholder="Search datasets, models, or insights..." />
            </div>

            <div className="header-actions">
                <div className="user-profile" onClick={() => navigate('/profile')} style={{ cursor: 'pointer' }}>
                    <div className="avatar">
                        <User size={20} />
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
