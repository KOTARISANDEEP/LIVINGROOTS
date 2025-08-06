const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

// Email configuration
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'your-email@gmail.com', // Replace with your email
        pass: 'your-app-password'     // Replace with your app password
    }
});

// Function to send welcome email
async function sendWelcomeEmail(userEmail, userName) {
    const mailOptions = {
        from: 'your-email@gmail.com',
        to: userEmail,
        subject: 'Welcome to LIVING ROOTS - Your Eco-Friendly Choice',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #2c3e50;">Welcome to LIVING ROOTS</h2>
                <p>Dear ${userName},</p>
                <p>Thank you for choosing LIVING ROOTS - your partner in eco-friendly final farewells.</p>
                <p>At LIVING ROOTS, we are committed to providing environmentally conscious options for both human and pet farewells. Our biodegradable coffins are crafted with care for both your loved ones and our planet.</p>
                <h3 style="color: #27ae60;">Our Promise:</h3>
                <ul>
                    <li>100% Biodegradable Materials</li>
                    <li>Eco-Friendly Design</li>
                    <li>Customizable Options</li>
                    <li>Respectful Service</li>
                </ul>
                <p>If you have any questions or need assistance, please don't hesitate to reach out.</p>
                <p style="color: #27ae60;">Have a life after death</p>
                <p>Best regards,<br>LIVING ROOTS Team</p>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        logEmailHistory(userEmail, 'Welcome Email', true);
    } catch (error) {
        logEmailHistory(userEmail, 'Welcome Email', false, error.message);
        throw error;
    }
}

// Function to log email history
function logEmailHistory(userEmail, emailType, success, error = null) {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        userEmail,
        emailType,
        success,
        error
    };

    const historyPath = path.join(__dirname, '..', 'history', 'email_history.json');
    let history = [];

    try {
        if (fs.existsSync(historyPath)) {
            history = JSON.parse(fs.readFileSync(historyPath));
        }
        history.push(logEntry);
        fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
    } catch (err) {
        console.error('Error logging email history:', err);
    }
}

module.exports = {
    sendWelcomeEmail
};
