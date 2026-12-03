
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const verifyEmailConnection = async () => {
  await transporter.verify();
  console.log('Brevo SMTP connection successful');
};

export const sendPasswordResetEmail = async (email, resetUrl) => {
  await transporter.sendMail({
    from: {
      name: 'CivicPulse',
      address: process.env.EMAIL_FROM,
    },
    to: email,
    subject: 'Reset your CivicPulse password',
    text: `You requested a password reset. Open this link within 15 minutes: ${resetUrl}\n\nIf you did not request this, ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>CivicPulse Password Reset</h2>
        <p>We received a request to reset your password.</p>
        <p>This link expires in <strong>15 minutes</strong>.</p>
        <a href="${resetUrl}"
           style="display:inline-block;padding:12px 20px;background:#2563eb;color:white;text-decoration:none;border-radius:6px;">
          Reset Password
        </a>
        <p>If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
};
