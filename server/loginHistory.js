const fs = require('fs');
const path = require('path');

function logLogin(email, success, details = '') {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        email,
        success,
        details,
        ipAddress: '', // Can be added from request object if needed
        userAgent: ''  // Can be added from request headers if needed
    };

    const historyPath = path.join(__dirname, '..', 'history', 'login_history.json');
    let history = [];

    try {
        if (fs.existsSync(historyPath)) {
            history = JSON.parse(fs.readFileSync(historyPath));
        }
        history.push(logEntry);
        fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
    } catch (err) {
        console.error('Error logging login history:', err);
    }
}

function getLoginHistory() {
    const historyPath = path.join(__dirname, '..', 'history', 'login_history.json');
    try {
        if (fs.existsSync(historyPath)) {
            return JSON.parse(fs.readFileSync(historyPath));
        }
        return [];
    } catch (err) {
        console.error('Error reading login history:', err);
        return [];
    }
}

module.exports = {
    logLogin,
    getLoginHistory
};
