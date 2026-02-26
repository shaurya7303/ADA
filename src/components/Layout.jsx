import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import './Layout.css';

const Layout = () => {
    return (
        <div className="layout-container">
            <Sidebar />
            <div className="layout-content">
                <Header />
                <div className="layout-panels">
                    <Outlet />
                </div>
            </div>
        </div>
    );
};

export default Layout;
