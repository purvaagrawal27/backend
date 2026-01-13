import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

export const sendOTPEmail = async (email, otp) => {
  // Log OTP to console for development
  console.log('\n========================================');
  console.log('📧 OTP for', email);
  console.log('🔑 OTP Code:', otp);
  console.log('========================================\n');

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'MPCC Connect - Login OTP',
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>MPCC Connect Login</h2>
        <p>Your OTP for login is: <strong style="font-size: 24px;">${otp}</strong></p>
        <p>This OTP will expire in 10 minutes.</p>
        <p>If you didn't request this OTP, please ignore this email.</p>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    console.log('⚠️  Email not configured. Use the OTP shown above.');
    return true; // Return true anyway so login can proceed
  }
};

export const sendNotificationEmail = async (email, subject, message) => {
  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: subject,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>MPCC Connect Notification</h2>
        <p>${message}</p>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error('Error sending notification email:', error);
    return false;
  }
};

