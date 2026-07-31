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
    }
});

let alertSent = false;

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

        if (!alertSent) {
            alertSent = true; // Set this immediately to prevent duplicate triggers
            
            transporter.sendMail({
                from: process.env.EMAIL_USER,

                to: process.env.ALERT_EMAILS ? process.env.ALERT_EMAILS.split(',') : [],

                subject: "URGENT: Production Backend is DOWN",

                text: `
Production backend is currently unreachable.

URL: ${MAIN_BACKEND}
Time: ${new Date().toISOString()}
Error: ${error.message}

Please check the Render dashboard immediately.

Possible causes:
- Render payment failure
- Service suspension
- Deployment failure
- Backend crash
                `
            }).then(() => {
                console.log("Alert email sent.");
            }).catch(emailError => {
                console.error("Failed to send alert email:", emailError);
                alertSent = false; // Reset if failed so it can try again next time
            });
        }

        // IMPORTANT
        return res.status(200).json({
            status: "main-backend-down",
            alertSent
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