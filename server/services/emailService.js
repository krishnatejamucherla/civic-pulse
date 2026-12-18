
export const verifyEmailConnection = async () => {
  if (!process.env.BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is missing');
  }

  if (!process.env.EMAIL_FROM) {
    throw new Error('EMAIL_FROM is missing');
  }

  console.log('Brevo Email API configuration successful');
};

export const sendPasswordResetEmail = async (email, resetUrl) => {
  try {
    const response = await fetch(
      'https://api.brevo.com/v3/smtp/email',
      {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': process.env.BREVO_API_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: 'CivicPulse',
            email: process.env.EMAIL_FROM,
          },
          to: [
            {
              email: email,
            },
          ],
          subject: 'Reset your CivicPulse password',
          textContent: `You requested a password reset. Open this link within 15 minutes: ${resetUrl}\n\nIf you did not request this, ignore this email.`,
          htmlContent: `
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
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        `Brevo API failed (${response.status}): ${JSON.stringify(result)}`
      );
    }

    console.log('Password reset email accepted by Brevo:', result.messageId);

    return result;
  } catch (error) {
    console.error('Password reset email failed:', error.message);
    throw error;
  }
};
