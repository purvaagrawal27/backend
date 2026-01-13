import express from 'express';
import pool from '../config/database.js';
import { authenticate, authorizeAdmin } from '../middleware/auth.js';

const router = express.Router();

// Get all office bearers (Admin only)
router.get('/', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { status, division_id, district_id, search } = req.query;

    let query = `
      SELECT 
        ob.*,
        u.email as user_email,
        u.phone as user_phone,
        u.role,
        u.is_active,
        u.approval_status,
        d.name_english as division_name,
        dist.name_english as district_name,
        od.name_english as org_district_name
      FROM office_bearers ob
      JOIN users u ON ob.user_id = u.id
      LEFT JOIN divisions d ON ob.division_id = d.id
      LEFT JOIN districts dist ON ob.district_id = dist.id
      LEFT JOIN organizational_districts od ON ob.organizational_district_id = od.id
      WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    if (status) {
      query += ` AND u.approval_status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (division_id) {
      query += ` AND ob.division_id = $${paramIndex}`;
      params.push(division_id);
      paramIndex++;
    }

    if (district_id) {
      query += ` AND ob.district_id = $${paramIndex}`;
      params.push(district_id);
      paramIndex++;
    }

    if (search) {
      query += ` AND (ob.full_name_english ILIKE $${paramIndex} OR ob.full_name_marathi ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    query += ' ORDER BY ob.created_at DESC';

    const result = await pool.query(query, params);

    // Get current positions for each office bearer
    for (let bearer of result.rows) {
      const positions = await pool.query(
        'SELECT * FROM positions WHERE office_bearer_id = $1 AND is_current = true',
        [bearer.id]
      );
      bearer.current_positions = positions.rows;
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Get office bearers error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single office bearer
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is admin or viewing their own profile
    if (req.user.role !== 'admin' && req.user.office_bearer_id !== id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const result = await pool.query(
      `SELECT 
        ob.*,
        u.email as user_email,
        u.phone as user_phone,
        u.role,
        u.is_active,
        u.approval_status,
        d.name_english as division_name,
        d.name_marathi as division_name_marathi,
        dist.name_english as district_name,
        dist.name_marathi as district_name_marathi,
        od.name_english as org_district_name,
        od.name_marathi as org_district_name_marathi
      FROM office_bearers ob
      JOIN users u ON ob.user_id = u.id
      LEFT JOIN divisions d ON ob.division_id = d.id
      LEFT JOIN districts dist ON ob.district_id = dist.id
      LEFT JOIN organizational_districts od ON ob.organizational_district_id = od.id
      WHERE ob.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Office bearer not found' });
    }

    // Get all positions (current and previous)
    const positions = await pool.query(
      'SELECT * FROM positions WHERE office_bearer_id = $1 ORDER BY is_current DESC, year_from DESC',
      [id]
    );

    const officeBearer = result.rows[0];
    officeBearer.positions = positions.rows;

    res.json(officeBearer);
  } catch (error) {
    console.error('Get office bearer error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create office bearer (Admin only)
router.post('/', authenticate, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    const { 
      email, 
      phone,
      role,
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
      positions
    } = req.body;

    // Create user
    const userResult = await client.query(
      `INSERT INTO users (email, phone, role, is_active, approval_status) 
       VALUES ($1, $2, $3, true, 'approved') 
       RETURNING id`,
      [email, phone, role || 'office_bearer']
    );

    const userId = userResult.rows[0].id;

    // Convert empty strings to null for optional enum fields
    const cleanedEducationalQualification = educational_qualification && educational_qualification.trim() !== '' 
      ? educational_qualification 
      : null;

    // Create office bearer profile
    await client.query(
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
      )`,
      [
        userId, full_name_english, full_name_marathi, gender, gender_other,
        mobile_number, whatsapp_number, address, birth_date, voter_id, religion,
        caste_english, caste_marathi, category, is_divyang, email,
        division_id, district_id, organizational_district_id, block,
        cleanedEducationalQualification, election_experience, facebook_url,
        twitter_url, instagram_url, youtube_url
      ]
    );

    // Insert positions if provided and valid
    if (positions && Array.isArray(positions)) {
      for (const position of positions) {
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

    await client.query('COMMIT');

    res.status(201).json({ message: 'Office bearer created successfully', id: userId });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create office bearer error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Update office bearer
router.put('/:id', authenticate, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'admin';
    const isOwnProfile = req.user.office_bearer_id === id;

    if (!isAdmin && !isOwnProfile) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await client.query('BEGIN');

    const updateData = req.body;

    // Fields that only admin can update
    const adminOnlyFields = ['full_name_english', 'full_name_marathi', 'mobile_number', 'email'];
    
    // If office bearer is updating, check for restricted fields
    if (!isAdmin) {
      // Create change requests for restricted fields
      for (const field of adminOnlyFields) {
        if (updateData[field] !== undefined) {
          const oldValue = await client.query(
            `SELECT ${field} FROM office_bearers WHERE id = $1`,
            [id]
          );

          await client.query(
            `INSERT INTO profile_change_requests (office_bearer_id, field_name, old_value, new_value, status)
             VALUES ($1, $2, $3, $4, 'pending')`,
            [id, field, oldValue.rows[0][field], updateData[field]]
          );

          delete updateData[field]; // Remove from direct update
        }
      }

      // Notify admins about change request
      const admins = await client.query("SELECT id FROM users WHERE role = 'admin'");
      for (const admin of admins.rows) {
        await client.query(
          `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [admin.id, 'Profile Change Request', 'An office bearer has requested profile changes', 'profile_change', id]
        );
      }
    }

    // Build dynamic update query for allowed fields
    const allowedFields = Object.keys(updateData).filter(key => 
      !adminOnlyFields.includes(key) || isAdmin
    );

    if (allowedFields.length > 0) {
      const setClause = allowedFields.map((key, index) => `${key} = $${index + 2}`).join(', ');
      const values = allowedFields.map(key => updateData[key]);

      await client.query(
        `UPDATE office_bearers SET ${setClause}, updated_at = NOW() WHERE id = $1`,
        [id, ...values]
      );
    }

    // Handle positions update if provided
    if (updateData.positions) {
      // Delete existing positions
      await client.query('DELETE FROM positions WHERE office_bearer_id = $1', [id]);

      // Insert new positions
      for (const position of updateData.positions) {
        await client.query(
          `INSERT INTO positions (
            office_bearer_id, position_type, committee_name, frontal_name,
            department_name, cell_name, level, level_name, position_name,
            position_name_marathi, year_from, year_to, is_current, state, state_district
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            id, position.position_type, position.committee_name, position.frontal_name,
            position.department_name, position.cell_name, position.level, position.level_name,
            position.position_name, position.position_name_marathi, position.year_from,
            position.year_to, position.is_current, position.state, position.state_district
          ]
        );
      }
    }

    await client.query('COMMIT');

    const message = isAdmin 
      ? 'Office bearer updated successfully' 
      : 'Profile update request submitted for admin approval';

    res.json({ message });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update office bearer error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Delete office bearer (Admin only)
router.delete('/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query('DELETE FROM users WHERE id = $1', [id]);

    res.json({ message: 'Office bearer deleted successfully' });
  } catch (error) {
    console.error('Delete office bearer error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Approve/Reject signup request (Admin only)
router.post('/:id/approve', authenticate, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const { status } = req.body; // 'approved' or 'rejected'

    await client.query('BEGIN');

    await client.query(
      'UPDATE users SET approval_status = $1, is_active = $2, updated_at = NOW() WHERE id = $3',
      [status, status === 'approved', id]
    );

    // Notify the user
    const user = await client.query('SELECT email FROM users WHERE id = $1', [id]);
    
    await client.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES ($1, $2, $3, $4)`,
      [
        id,
        status === 'approved' ? 'Application Approved' : 'Application Rejected',
        status === 'approved' 
          ? 'Your application has been approved. You can now login.' 
          : 'Your application has been rejected. Please contact admin for more information.',
        'signup_request'
      ]
    );

    await client.query('COMMIT');

    res.json({ message: `Application ${status} successfully` });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Approve/Reject error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Change user role (Admin only)
router.post('/:id/change-role', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['admin', 'office_bearer'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    await pool.query(
      'UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2',
      [role, id]
    );

    res.json({ message: 'Role updated successfully' });
  } catch (error) {
    console.error('Change role error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get pending profile change requests (Admin only)
router.get('/change-requests/pending', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        pcr.*,
        ob.full_name_english,
        ob.full_name_marathi
      FROM profile_change_requests pcr
      JOIN office_bearers ob ON pcr.office_bearer_id = ob.id
      WHERE pcr.status = 'pending'
      ORDER BY pcr.requested_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get change requests error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Approve/Reject profile change request (Admin only)
router.post('/change-requests/:id/review', authenticate, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const { status } = req.body; // 'approved' or 'rejected'

    await client.query('BEGIN');

    const request = await client.query(
      'SELECT * FROM profile_change_requests WHERE id = $1',
      [id]
    );

    if (request.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Request not found' });
    }

    const changeRequest = request.rows[0];

    // Update request status
    await client.query(
      'UPDATE profile_change_requests SET status = $1, reviewed_at = NOW(), reviewed_by = $2 WHERE id = $3',
      [status, req.user.id, id]
    );

    // If approved, apply the change
    if (status === 'approved') {
      await client.query(
        `UPDATE office_bearers SET ${changeRequest.field_name} = $1, updated_at = NOW() WHERE id = $2`,
        [changeRequest.new_value, changeRequest.office_bearer_id]
      );

      // If email or phone changed, update user table
      if (changeRequest.field_name === 'email') {
        await client.query(
          'UPDATE users SET email = $1 WHERE id = $2',
          [changeRequest.new_value, changeRequest.office_bearer_id]
        );
      } else if (changeRequest.field_name === 'mobile_number') {
        await client.query(
          'UPDATE users SET phone = $1 WHERE id = $2',
          [changeRequest.new_value, changeRequest.office_bearer_id]
        );
      }
    }

    // Notify office bearer
    await client.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES ($1, $2, $3, $4)`,
      [
        changeRequest.office_bearer_id,
        'Profile Change Request ' + (status === 'approved' ? 'Approved' : 'Rejected'),
        `Your request to change ${changeRequest.field_name} has been ${status}`,
        'profile_change'
      ]
    );

    await client.query('COMMIT');

    res.json({ message: `Change request ${status} successfully` });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Review change request error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

export default router;

