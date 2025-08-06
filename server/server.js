const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const mysql = require('mysql2/promise');
const session = require('express-session');
const moment = require('moment');

const app = express();
const port = 3000;

// MySQL Connection Pool
const pool = mysql.createPool({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '12345',
    database: 'livingroots',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Test database connection
async function testConnection() {
    try {
        const connection = await pool.getConnection();
        console.log('Successfully connected to MySQL database');
        connection.release();
    } catch (error) {
        console.error('Error connecting to the database:', error);
        process.exit(1);
    }
}

testConnection();

// Session middleware
app.use(session({
    secret: 'your-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // Set to true if using HTTPS
}));

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '..')));

// Ensure history and data directories exist
const historyDir = path.join(__dirname, '..', 'history');
const dataDir = path.join(__dirname, '..', 'data');
[historyDir, dataDir].forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir);
    }
});

// Initialize history files if they don't exist
const loginHistoryPath = path.join(historyDir, 'login_history.json');
const userHistoryPath = path.join(historyDir, 'user_history.json');
const usersPath = path.join(dataDir, 'users.json');
const paymentHistoryPath = path.join(historyDir, 'payment_history.json');

[
    { path: loginHistoryPath, default: '[]' },
    { path: userHistoryPath, default: '[]' },
    { path: usersPath, default: '[]' },
    { path: paymentHistoryPath, default: '[]' }
].forEach(file => {
    if (!fs.existsSync(file.path)) {
        fs.writeFileSync(file.path, file.default);
    }
});

// User authentication endpoints
// Verify reCAPTCHA token
async function verifyCaptcha(token) {
    try {
        const response = await axios.post('https://www.google.com/recaptcha/api/siteverify', null, {
            params: {
                secret: '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe',  // Test secret key
                response: token
            }
        });
        return response.data.success;
    } catch (error) {
        console.error('CAPTCHA verification error:', error);
        return false;
    }
}

app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, recaptchaResponse } = req.body;
        
        // Input validation
        if (!name || !email || !password || !recaptchaResponse) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        
        // Load existing users
        let users = [];
        if (fs.existsSync(usersPath)) {
            users = JSON.parse(fs.readFileSync(usersPath));
        }
        
        // Verify CAPTCHA
        const isCaptchaValid = await verifyCaptcha(recaptchaResponse);
        if (!isCaptchaValid) {
            return res.status(400).json({ message: 'CAPTCHA verification failed' });
        }

        // Check if user already exists
        if (users.some(user => user.email === email)) {
            return res.status(400).json({ message: 'Email already registered' });
        }
        
        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Add new user
        const newUser = {
            id: Date.now().toString(),
            name,
            email,
            password: hashedPassword,
            createdAt: new Date().toISOString()
        };
        
        users.push(newUser);
        
        // Save updated users
        fs.writeFileSync(usersPath, JSON.stringify(users, null, 2));
        
        res.status(201).json({ message: 'Registration successful' });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error during registration' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password, recaptchaResponse } = req.body;
        
        // Input validation
        if (!email || !password || !recaptchaResponse) {
            return res.status(400).json({ message: 'Email and password are required' });
        }
        
        // Load users
        let users = [];
        if (fs.existsSync(usersPath)) {
            users = JSON.parse(fs.readFileSync(usersPath));
        }
        
        // Verify CAPTCHA
        const isCaptchaValid = await verifyCaptcha(recaptchaResponse);
        if (!isCaptchaValid) {
            return res.status(400).json({ message: 'CAPTCHA verification failed' });
        }

        // Find user
        const user = users.find(u => u.email === email);
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        
        // Verify password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        
        // Log successful login to MySQL
        const userAgent = req.headers['user-agent'];
        const ipAddress = req.ip || req.connection.remoteAddress;
        
        await pool.execute(
            'INSERT INTO login_history (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
            [user.id, ipAddress, userAgent]
        );
        
        res.json({ 
            message: 'Login successful',
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            },
            token: user.id // Using user.id as a simple token for now
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error during login' });
    }
});

// API endpoint to log user activity
app.post('/api/log', (req, res) => {
    const { type, data } = req.body;
    const timestamp = new Date().toISOString();
    const logEntry = { timestamp, ...data };

    try {
        let historyFile = type === 'login' ? loginHistoryPath : userHistoryPath;
        let history = JSON.parse(fs.readFileSync(historyFile));
        history.push(logEntry);
        fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
        res.json({ success: true });
    } catch (error) {
        console.error('Error logging activity:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// API endpoint to get history
// Login history endpoint
app.get('/api/login-history', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            'SELECT * FROM login_history ORDER BY login_timestamp DESC LIMIT 50'
        );
        
        // Format the dates and clean up the data
        const history = rows.map(row => ({
            ...row,
            login_timestamp: moment(row.login_timestamp).format('YYYY-MM-DD HH:mm:ss'),
            created_at: moment(row.created_at).format('YYYY-MM-DD HH:mm:ss')
        }));
        
        res.json({ history });
    } catch (error) {
        console.error('Error fetching login history:', error);
        res.status(500).json({ message: 'Error fetching login history' });
    }
});

app.get('/api/history/:type', (req, res) => {
    const { type } = req.params;
    const historyFile = type === 'login' ? loginHistoryPath : userHistoryPath;

    try {
        const history = JSON.parse(fs.readFileSync(historyFile));
        res.json(history);
    } catch (error) {
        console.error('Error reading history:', error);
        res.status(500).json({ error: error.message });
    }
});

// Payment endpoint
app.post('/api/payments', async (req, res) => {
    try {
        const payment = req.body;
        
        // Validate payment data
        if (!payment.method || !payment.amount) {
            return res.status(400).json({ message: 'Invalid payment data' });
        }
        
        // Add payment ID and status
        payment.id = Date.now().toString();
        payment.status = 'completed';
        
        // Load existing payments
        const payments = JSON.parse(fs.readFileSync(paymentHistoryPath));
        
        // Add new payment
        payments.push(payment);
        
        // Save updated payments
        fs.writeFileSync(paymentHistoryPath, JSON.stringify(payments, null, 2));
        
        res.status(200).json({ 
            message: 'Payment processed successfully',
            paymentId: payment.id
        });
    } catch (error) {
        console.error('Payment processing error:', error);
        res.status(500).json({ message: 'Error processing payment' });
    }
});

// Get payment history
app.get('/api/payments/:userId', (req, res) => {
    try {
        const { userId } = req.params;
        const payments = JSON.parse(fs.readFileSync(paymentHistoryPath));
        const userPayments = payments.filter(payment => payment.userId === userId);
        res.json(userPayments);
    } catch (error) {
        console.error('Error fetching payment history:', error);
        res.status(500).json({ message: 'Error fetching payment history' });
    }
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
