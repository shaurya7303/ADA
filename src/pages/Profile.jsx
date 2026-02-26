import React, { useState, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { UserRound, Save, Loader2, Camera } from 'lucide-react';
import './Pages.css';

const Profile = () => {
    const { user, updateProfile } = useAuth();

    const [name, setName] = useState(user?.name || '');
    const [email, setEmail] = useState(user?.email || '');
    const [avatar, setAvatar] = useState(user?.avatar || null);

    const [isSaving, setIsSaving] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const fileInputRef = useRef(null);

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Check if image
        if (!file.type.startsWith('image/')) {
            setErrorMsg('Please upload a valid image file.');
            return;
        }

        // Limit to 5MB
        if (file.size > 5 * 1024 * 1024) {
            setErrorMsg('Image size should be less than 5MB.');
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setAvatar(reader.result);
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        setSuccessMsg('');
        setErrorMsg('');

        try {
            await updateProfile(name, email, avatar);
            setSuccessMsg("Profile updated successfully!");
            setTimeout(() => setSuccessMsg(''), 3000);
        } catch (error) {
            console.error(error);
            setErrorMsg("Failed to update profile. " + (error.message || ""));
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

                {errorMsg && (
                    <div className="alert-card error mb-4">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                    {/* Avatar Upload Section */}
                    <div className="flex flex-col items-center gap-4 mb-2">
                        <div
                            className="relative rounded-full overflow-hidden border-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center bg-gray-50 dark:bg-gray-800"
                            style={{ width: '120px', height: '120px', cursor: 'pointer' }}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {avatar ? (
                                <img src={avatar} alt="Profile Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                                <UserRound size={48} className="text-gray-400" />
                            )}
                            <div className="absolute inset-0 bg-black bg-opacity-40 flex flex-col items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                                <Camera size={24} color="#fff" />
                                <span className="text-xs text-white font-medium mt-1">Upload</span>
                            </div>
                        </div>
                        <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef}
                            style={{ display: 'none' }}
                            onChange={handleImageChange}
                        />
                        <span className="text-xs text-muted">Click image to upload. Max size: 5MB</span>
                    </div>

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
