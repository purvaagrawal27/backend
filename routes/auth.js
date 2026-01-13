import express from 'express';
import jwt from 'jsonwebtoken';
import pool from '../config/database.js';
import { generateOTP, storeOTP, verifyOTP } from '../utils/otpService.js';
import { sendOTPEmail } from '../utils/emailService.js';

const router = express.Router();

// Request OTP for login
router.post('/request-otp', async (req, res) => {
  try {
    const { identifier } = req.body; // email or phone

    if (!identifier) {
      return res.status(400).json({ message: 'Email or phone number is required' });
    }

    // Check if user exists
    const userResult = await pool.query(
      'SELECT * FROM users WHERE email = $1 OR phone = $1',
      [identifier]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    const user = userResult.rows[0];

    if (!user.is_active) {
      if (user.approval_status === 'pending') {
        return res.status(403).json({ 
          message: 'Admin is verifying your profile. You will get notified soon.' 
        });
      } else if (user.approval_status === 'rejected') {
        return res.status(403).json({ 
          message: 'Your signup request was rejected. Please contact admin.' 
        });
      }
    }

    // Generate and send OTP
    const otp = generateOTP();
    await storeOTP(user.email, user.phone, otp);

    // Send OTP via email
    await sendOTPEmail(user.email, otp);

    res.json({ 
      message: 'OTP sent successfully',
      email: user.email.replace(/(.{2})(.*)(@.*)/, '$1***$3') // Masked email
    });
  } catch (error) {
    console.error('Request OTP error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Verify OTP and login
router.post('/verify-otp', async (req, res) => {
  try {
    const { identifier, otp } = req.body;

    if (!identifier || !otp) {
      return res.status(400).json({ message: 'Identifier and OTP are required' });
    }

    // Verify OTP
    const isValid = await verifyOTP(identifier, otp);

    if (!isValid) {
      return res.status(401).json({ message: 'Invalid or expired OTP' });
    }

    // Get user details
    const userResult = await pool.query(
      'SELECT u.*, ob.id as office_bearer_id FROM users u LEFT JOIN office_bearers ob ON u.id = ob.user_id WHERE u.email = $1 OR u.phone = $1',
      [identifier]
    );

    const user = userResult.rows[0];

    // Generate JWT token
    const token = jwt.sign(
      { 
        id: user.id, 
        email: user.email, 
        role: user.role,
        office_bearer_id: user.office_bearer_id
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        office_bearer_id: user.office_bearer_id
      }
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Signup request
router.post('/signup', async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    const { 
      email, 
      phone,
      full_name_english,
      full_name_marathi,
      gender,
      gender_other,
      mobile_number,
      whatsapp_number,
      address,
      birth_date,
      voter_id,
      religion,
      caste_english,
      caste_marathi,
      category,
      is_divyang,
      division_id,
      district_id,
      organizational_district_id,
      block,
      educational_qualification,
      election_experience,
      facebook_url,
      twitter_url,
      instagram_url,
      youtube_url,
      current_positions
    } = req.body;

    // Check if user already exists
    const existingUser = await client.query(
      'SELECT * FROM users WHERE email = $1 OR phone = $2',
      [email, phone]
    );

    if (existingUser.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create user
    const userResult = await client.query(
      `INSERT INTO users (email, phone, role, is_active, approval_status) 
       VALUES ($1, $2, 'office_bearer', false, 'pending') 
       RETURNING id`,
      [email, phone]
    );

    const userId = userResult.rows[0].id;

    // Convert empty strings to null for optional enum fields
    const cleanedEducationalQualification = educational_qualification && educational_qualification.trim() !== '' 
      ? educational_qualification 
      : null;

    // Create office bearer profile
    const officeBearerResult = await client.query(
      `INSERT INTO office_bearers (
        id, user_id, full_name_english, full_name_marathi, gender, gender_other,
        mobile_number, whatsapp_number, address, birth_date, voter_id, religion,
        caste_english, caste_marathi, category, is_divyang, email,
        division_id, district_id, organizational_district_id, block,
        educational_qualification, election_experience, facebook_url,
        twitter_url, instagram_url, youtube_url
      ) VALUES (
        $1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21, $22, $23, $24, $25, $26
      ) RETURNING id`,
      [
        userId, full_name_english, full_name_marathi, gender, gender_other,
        mobile_number, whatsapp_number, address, birth_date, voter_id, religion,
        caste_english, caste_marathi, category, is_divyang, email,
        division_id, district_id, organizational_district_id, block,
        cleanedEducationalQualification, election_experience, facebook_url,
        twitter_url, instagram_url, youtube_url
      ]
    );

    // Insert current positions if provided and valid
    if (current_positions && Array.isArray(current_positions)) {
      for (const position of current_positions) {
        // Skip positions without required fields
        if (!position.position_name || !position.year_from) {
          continue;
        }

        // Set default position_type if not provided (committee is most common)
        const positionType = position.position_type || 'committee';

        await client.query(
          `INSERT INTO positions (
            office_bearer_id, position_type, committee_name, frontal_name,
            department_name, cell_name, level, level_name, position_name,
            position_name_marathi, year_from, year_to, is_current, state, state_district
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            userId, positionType, position.committee_name || null, position.frontal_name || null,
            position.department_name || null, position.cell_name || null, position.level || null, 
            position.level_name || null, position.position_name, position.position_name_marathi || null, 
            position.year_from, position.year_to || null, position.is_current !== false, 
            position.state || null, position.state_district || null
          ]
        );
      }
    }

    // Notify all admins
    const admins = await client.query(
      "SELECT id FROM users WHERE role = 'admin'"
    );

    for (const admin of admins.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          admin.id,
          'New Signup Request',
          `${full_name_english} has submitted a signup request`,
          'signup_request',
          userId
        ]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({ 
      message: 'Signup request submitted successfully. Admin will review and approve your request.' 
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

export default router;

