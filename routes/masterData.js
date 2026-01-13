import express from 'express';
import pool from '../config/database.js';
import { authenticate, authorizeAdmin } from '../middleware/auth.js';

const router = express.Router();

// ==================== ORGANIZATION TYPES ====================

// Get all organization types (Public - for dropdowns)
router.get('/organization-types', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM organization_types 
       WHERE deleted_at IS NULL AND is_active = true 
       ORDER BY display_order, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get organization types error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all organization types (Admin - including deleted)
router.get('/organization-types/admin', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM organization_types ORDER BY display_order, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get organization types error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create organization type (Admin only)
router.post('/organization-types', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { name, name_marathi, display_order } = req.body;
    
    const result = await pool.query(
      `INSERT INTO organization_types (name, name_marathi, display_order) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [name, name_marathi, display_order || 0]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create organization type error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'Organization type already exists' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// Update organization type (Admin only)
router.put('/organization-types/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, name_marathi, display_order, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE organization_types 
       SET name = $1, name_marathi = $2, display_order = $3, is_active = $4, updated_at = CURRENT_TIMESTAMP
       WHERE id = $5 AND deleted_at IS NULL
       RETURNING *`,
      [name, name_marathi, display_order, is_active, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Organization type not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update organization type error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Soft delete organization type (Admin only)
router.delete('/organization-types/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      `UPDATE organization_types 
       SET deleted_at = CURRENT_TIMESTAMP 
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Organization type not found' });
    }
    
    res.json({ message: 'Organization type deleted successfully' });
  } catch (error) {
    console.error('Delete organization type error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==================== SUB-ORGANIZATIONS ====================

// Get sub-organizations by type (Public)
router.get('/sub-organizations/type/:typeId', async (req, res) => {
  try {
    const { typeId } = req.params;
    
    const result = await pool.query(
      `SELECT * FROM sub_organizations 
       WHERE organization_type_id = $1 AND deleted_at IS NULL AND is_active = true 
       ORDER BY display_order, name`,
      [typeId]
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Get sub-organizations error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all sub-organizations (Admin)
router.get('/sub-organizations/admin', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT so.*, ot.name as org_type_name, ot.name_marathi as org_type_name_marathi
       FROM sub_organizations so
       LEFT JOIN organization_types ot ON so.organization_type_id = ot.id
       ORDER BY so.display_order, so.name`
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Get sub-organizations error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create sub-organization (Admin only)
router.post('/sub-organizations', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { organization_type_id, name, name_marathi, code, display_order } = req.body;
    
    const result = await pool.query(
      `INSERT INTO sub_organizations (organization_type_id, name, name_marathi, code, display_order) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [organization_type_id, name, name_marathi, code, display_order || 0]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create sub-organization error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'Sub-organization code already exists' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// Update sub-organization (Admin only)
router.put('/sub-organizations/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { organization_type_id, name, name_marathi, code, display_order, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE sub_organizations 
       SET organization_type_id = $1, name = $2, name_marathi = $3, code = $4, 
           display_order = $5, is_active = $6, updated_at = CURRENT_TIMESTAMP
       WHERE id = $7 AND deleted_at IS NULL
       RETURNING *`,
      [organization_type_id, name, name_marathi, code, display_order, is_active, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Sub-organization not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update sub-organization error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Soft delete sub-organization (Admin only)
router.delete('/sub-organizations/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      `UPDATE sub_organizations 
       SET deleted_at = CURRENT_TIMESTAMP 
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Sub-organization not found' });
    }
    
    res.json({ message: 'Sub-organization deleted successfully' });
  } catch (error) {
    console.error('Delete sub-organization error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==================== POSITIONS ====================

// Get all positions (Public)
router.get('/positions', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM master_positions 
       WHERE deleted_at IS NULL AND is_active = true 
       ORDER BY display_order, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get positions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all positions (Admin - including deleted)
router.get('/positions/admin', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM master_positions ORDER BY display_order, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get positions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create position (Admin only)
router.post('/positions', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { name, name_marathi, code, display_order } = req.body;
    
    const result = await pool.query(
      `INSERT INTO master_positions (name, name_marathi, code, display_order) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [name, name_marathi, code, display_order || 0]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create position error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'Position code already exists' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// Update position (Admin only)
router.put('/positions/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, name_marathi, code, display_order, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE master_positions 
       SET name = $1, name_marathi = $2, code = $3, display_order = $4, is_active = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 AND deleted_at IS NULL
       RETURNING *`,
      [name, name_marathi, code, display_order, is_active, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Position not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update position error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Soft delete position (Admin only)
router.delete('/positions/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      `UPDATE master_positions 
       SET deleted_at = CURRENT_TIMESTAMP 
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Position not found' });
    }
    
    res.json({ message: 'Position deleted successfully' });
  } catch (error) {
    console.error('Delete position error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==================== STATES ====================

// Get all states (Public)
router.get('/states', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM master_states 
       WHERE deleted_at IS NULL AND is_active = true 
       ORDER BY name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get states error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all states (Admin - including deleted)
router.get('/states/admin', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM master_states ORDER BY name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get states error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create state (Admin only)
router.post('/states', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { name, code } = req.body;
    
    const result = await pool.query(
      `INSERT INTO master_states (name, code) 
       VALUES ($1, $2) 
       RETURNING *`,
      [name, code]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create state error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'State already exists' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// Update state (Admin only)
router.put('/states/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE master_states 
       SET name = $1, code = $2, is_active = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 AND deleted_at IS NULL
       RETURNING *`,
      [name, code, is_active, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'State not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update state error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Soft delete state (Admin only)
router.delete('/states/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      `UPDATE master_states 
       SET deleted_at = CURRENT_TIMESTAMP 
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'State not found' });
    }
    
    res.json({ message: 'State deleted successfully' });
  } catch (error) {
    console.error('Delete state error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==================== DISTRICTS ====================

// Get districts by state (Public)
router.get('/districts/state/:stateId', async (req, res) => {
  try {
    const { stateId } = req.params;
    
    const result = await pool.query(
      `SELECT * FROM master_districts 
       WHERE state_id = $1 AND deleted_at IS NULL AND is_active = true 
       ORDER BY name`,
      [stateId]
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Get districts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all districts (Admin)
router.get('/districts/admin', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT d.*, s.name as state_name, s.code as state_code
       FROM master_districts d
       LEFT JOIN master_states s ON d.state_id = s.id
       ORDER BY s.name, d.name`
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Get districts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create district (Admin only)
router.post('/districts', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { state_id, name, code } = req.body;
    
    const result = await pool.query(
      `INSERT INTO master_districts (state_id, name, code) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [state_id, name, code]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create district error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'District already exists for this state' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// Update district (Admin only)
router.put('/districts/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { state_id, name, code, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE master_districts 
       SET state_id = $1, name = $2, code = $3, is_active = $4, updated_at = CURRENT_TIMESTAMP
       WHERE id = $5 AND deleted_at IS NULL
       RETURNING *`,
      [state_id, name, code, is_active, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'District not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update district error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Soft delete district (Admin only)
router.delete('/districts/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      `UPDATE master_districts 
       SET deleted_at = CURRENT_TIMESTAMP 
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'District not found' });
    }
    
    res.json({ message: 'District deleted successfully' });
  } catch (error) {
    console.error('Delete district error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;

