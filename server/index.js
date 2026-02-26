import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import db from './database.js';
import edaEngine from './edaEngine.js';
import preprocessingEngine from './preprocessingEngine.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const PORT = 5000;
const JWT_SECRET = 'ada-super-secret-key-for-local-dev';

// Register Endpoint
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ error: 'Please provide all required fields' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        db.run(`INSERT INTO users (name, email, password) VALUES (?, ?, ?)`, [name, email, hashedPassword], function (err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: 'Email already exists' });
                }
                console.error(err);
                return res.status(500).json({ error: 'Database error' });
            }
            res.status(201).json({ message: 'User registered successfully! Please login.' });
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Login Endpoint
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Please provide email and password' });
    }

    db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Database error' });
        }

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, name: user.name },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ token, user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar } });
    });
});

// Get Current User (Me)
app.get('/api/auth/me', (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        db.get(`SELECT id, name, email, avatar FROM users WHERE id = ?`, [decoded.id], (err, user) => {
            if (err || !user) return res.status(404).json({ error: 'User not found' });
            res.json({ user });
        });
    } catch (error) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

// Update Profile
app.put('/api/auth/profile', (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const { name, email, avatar } = req.body;

        db.run(`UPDATE users SET name = ?, email = ?, avatar = ? WHERE id = ?`, [name, email, avatar, decoded.id], function (err) {
            if (err) {
                console.error(err);
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: 'Email already exists' });
                }
                return res.status(500).json({ error: 'Database error' });
            }

            // Return new token
            const newToken = jwt.sign(
                { id: decoded.id, email: email, name: name },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            res.json({ token: newToken, user: { id: decoded.id, name, email, avatar } });
        });
    } catch (error) {
        console.error(error);
        res.status(401).json({ error: 'Invalid or expired token' });
    }
});

// Post EDA Analytics Route
app.post('/api/eda', (req, res) => {
    try {
        const { dataset, config } = req.body;

        if (!dataset || !config) {
            return res.status(400).json({ error: 'Missing dataset or EDA configuration payload.' });
        }

        const result = edaEngine.run_eda(dataset, config);
        res.json(result);
    } catch (err) {
        console.error("EDA Engine Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Post Preprocessing Engine Route
app.post('/api/preprocess', (req, res) => {
    try {
        const { dataset, config } = req.body;

        if (!dataset || !config) {
            return res.status(400).json({ error: 'Missing dataset or Preprocessing configuration payload.' });
        }

        const result = preprocessingEngine.run_pipeline(dataset, config);
        res.json(result);
    } catch (err) {
        console.error("Preprocessing Engine Error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Backend Database server running on http://localhost:${PORT}`);
});
