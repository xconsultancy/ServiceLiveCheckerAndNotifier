import "dotenv/config";
import express from "express";
import nodemailer from "nodemailer";

const app = express();

const MAIN_BACKEND = process.env.MAIN_BACKEND_URL;

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
});

let alertSent = false;

async function sendAlertEmail(errorMessage) {
    const recipients = process.env.ALERT_EMAILS ? process.env.ALERT_EMAILS.split(',') : [];

    console.log(`Attempting to send alert email to: ${recipients.join(', ')}`);

    await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: recipients,
        subject: "URGENT: Production Backend is DOWN",
        text: `
Production backend is currently unreachable.

URL: ${MAIN_BACKEND}
Time: ${new Date().toISOString()}
Error: ${errorMessage}

Please check the Render dashboard immediately.

Possible causes:
- Render payment failure
- Service suspension
- Deployment failure
- Backend crash
        `
    });

    console.log("Alert email sent successfully.");
}

app.get("/check-backend", async (req, res) => {
    try {
        const response = await fetch(`${MAIN_BACKEND}/health`, {
            signal: AbortSignal.timeout(15000)
        });

        if (!response.ok) {
            throw new Error(`Backend returned ${response.status}`);
        }

        // Backend has recovered
        if (alertSent) {
            console.log("Backend recovered");
            alertSent = false;
        }

        return res.status(200).json({
            status: "healthy"
        });

    } catch (error) {

        console.error("Backend DOWN:", error.message);

        let emailStatus = "skipped (already alerted)";

        if (!alertSent) {
            try {
                await sendAlertEmail(error.message);
                alertSent = true;
                emailStatus = "sent";
            } catch (emailError) {
                console.error("Failed to send alert email:", emailError.message);
                emailStatus = `failed: ${emailError.message}`;
                // alertSent stays false so it retries next time
            }
        }

        // IMPORTANT
        return res.status(200).json({
            status: "main-backend-down",
            alertSent,
            emailStatus
        });
    }
});

app.get("/", (req, res) => {
    res.send("Backend Monitor Running");
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`Backend Monitor Server running on port ${port}`);
});