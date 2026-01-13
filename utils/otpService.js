import pool from '../config/database.js';

// Generate 6-digit OTP
export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Store OTP in database
export const storeOTP = async (email, phone, otp) => {
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  await pool.query(
    'INSERT INTO otps (email, phone, otp, expires_at) VALUES ($1, $2, $3, $4)',
    [email, phone, otp, expiresAt]
  );
};

// Verify OTP
export const verifyOTP = async (identifier, otp) => {
  const result = await pool.query(
    `SELECT * FROM otps 
     WHERE (email = $1 OR phone = $1) 
     AND otp = $2 
     AND expires_at > NOW() 
     AND is_used = false 
     ORDER BY created_at DESC 
     LIMIT 1`,
    [identifier, otp]
  );

  if (result.rows.length === 0) {
    return false;
  }

  // Mark OTP as used
  await pool.query(
    'UPDATE otps SET is_used = true WHERE id = $1',
    [result.rows[0].id]
  );

  return true;
};

// Clean up expired OTPs (can be run periodically)
export const cleanupExpiredOTPs = async () => {
  await pool.query('DELETE FROM otps WHERE expires_at < NOW()');
};

