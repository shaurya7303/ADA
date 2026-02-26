import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { UserRound, Save, Loader2 } from 'lucide-react';
import './Pages.css';

const Profile = () => {
    const { user, updateProfile } = useAuth();

    // Fallbacks just in case component paints before context validates
    const [name, setName] = useState(user?.name || '');
    const [email, setEmail] = useState(user?.email || '');
    const [isSaving, setIsSaving] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        setSuccessMsg('');

        try {
            await updateProfile(name, email);
            setSuccessMsg("Profile updated successfully!");
            setTimeout(() => setSuccessMsg(''), 3000);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="page-container max-w-2xl">
            <div className="page-header">
                <h2><UserRound className="inline-icon" /> Your Profile</h2>
                <p>Manage your account settings and preferences.</p>
            </div>

            <div className="card full-width p-6">
                {successMsg && (
                    <div className="alert-card success mb-4">
                        {successMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <div className="form-group">
                        <label className="text-sm font-semibold mb-1 block">Full Name</label>
                        <input
                            type="text"
                            className="w-full p-2.5 border rounded-lg bg-transparent"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group mb-4">
                        <label className="text-sm font-semibold mb-1 block">Email Address</label>
                        <input
                            type="email"
                            className="w-full p-2.5 border rounded-lg bg-transparent"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <button type="submit" className="btn-primary w-fit flex items-center gap-2" disabled={isSaving}>
                        {isSaving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default Profile;
