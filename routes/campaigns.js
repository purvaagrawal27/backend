import express from 'express';
import pool from '../config/database.js';
import { authenticate, authorizeAdmin } from '../middleware/auth.js';

const router = express.Router();

// Get all campaigns (hierarchical structure)
router.get('/', authenticate, async (req, res) => {
  try {
    const { owner_id, status } = req.query;

    let query = `
      SELECT 
        c.*,
        ob.full_name_english as owner_name,
        u.email as owner_email,
        creator.email as created_by_email
      FROM campaigns c
      LEFT JOIN office_bearers ob ON c.owner_id = ob.id
      LEFT JOIN users u ON ob.user_id = u.id
      LEFT JOIN users creator ON c.created_by = creator.id
      WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    if (owner_id) {
      query += ` AND c.owner_id = $${paramIndex}`;
      params.push(owner_id);
      paramIndex++;
    }

    if (status) {
      query += ` AND c.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    query += ' ORDER BY c.created_at DESC';

    const result = await pool.query(query, params);

    // Build hierarchical structure
    const campaigns = result.rows;
    const campaignMap = {};
    const rootCampaigns = [];

    campaigns.forEach(campaign => {
      campaign.subtasks = [];
      campaignMap[campaign.id] = campaign;
    });

    campaigns.forEach(campaign => {
      if (campaign.parent_campaign_id) {
        if (campaignMap[campaign.parent_campaign_id]) {
          campaignMap[campaign.parent_campaign_id].subtasks.push(campaign);
        }
      } else {
        rootCampaigns.push(campaign);
      }
    });

    res.json(rootCampaigns);
  } catch (error) {
    console.error('Get campaigns error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single campaign with all details
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT 
        c.*,
        ob.full_name_english as owner_name,
        u.email as owner_email,
        creator.email as created_by_email
      FROM campaigns c
      LEFT JOIN office_bearers ob ON c.owner_id = ob.id
      LEFT JOIN users u ON ob.user_id = u.id
      LEFT JOIN users creator ON c.created_by = creator.id
      WHERE c.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Campaign not found' });
    }

    const campaign = result.rows[0];

    // Get documents
    const documents = await pool.query(
      `SELECT * FROM campaign_documents WHERE campaign_id = $1`,
      [id]
    );
    campaign.documents = documents.rows;

    // Get subtasks
    const subtasks = await pool.query(
      `SELECT 
        c.*,
        ob.full_name_english as owner_name
      FROM campaigns c
      LEFT JOIN office_bearers ob ON c.owner_id = ob.id
      WHERE c.parent_campaign_id = $1
      ORDER BY c.created_at`,
      [id]
    );
    campaign.subtasks = subtasks.rows;

    res.json(campaign);
  } catch (error) {
    console.error('Get campaign error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create campaign/task (Admin or task owner can create subtasks)
router.post('/', authenticate, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { 
      parent_campaign_id,
      name,
      description,
      start_date,
      end_date,
      owner_id,
      documents
    } = req.body;

    // Check authorization
    if (parent_campaign_id) {
      // For subtasks, check if user is admin or owner of parent task
      const parentTask = await client.query(
        'SELECT owner_id FROM campaigns WHERE id = $1',
        [parent_campaign_id]
      );

      if (parentTask.rows.length === 0) {
        return res.status(404).json({ message: 'Parent campaign not found' });
      }

      const isOwner = parentTask.rows[0].owner_id === req.user.office_bearer_id;
      const isAdmin = req.user.role === 'admin';

      if (!isOwner && !isAdmin) {
        return res.status(403).json({ message: 'Only admin or parent task owner can create subtasks' });
      }
    } else {
      // Only admin can create root campaigns
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admin can create campaigns' });
      }
    }

    await client.query('BEGIN');

    // Create campaign
    const result = await client.query(
      `INSERT INTO campaigns (
        parent_campaign_id, name, description, start_date, end_date, 
        owner_id, created_by, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'not_started')
      RETURNING *`,
      [parent_campaign_id, name, description, start_date, end_date, owner_id, req.user.id]
    );

    const campaignId = result.rows[0].id;

    // Handle document uploads (if any)
    if (documents && Array.isArray(documents)) {
      for (const doc of documents) {
        await client.query(
          `INSERT INTO campaign_documents (campaign_id, file_name, file_path, file_type, uploaded_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [campaignId, doc.file_name, doc.file_path, doc.file_type, req.user.id]
        );
      }
    }

    // Notify the assigned owner
    await client.query(
      `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
       VALUES (
         (SELECT user_id FROM office_bearers WHERE id = $1),
         $2, $3, 'task_assigned', $4
       )`,
      [owner_id, 'New Task Assigned', `You have been assigned a new task: ${name}`, campaignId]
    );

    await client.query('COMMIT');

    res.status(201).json({ 
      message: 'Campaign created successfully',
      campaign: result.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create campaign error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Update campaign
router.put('/:id', authenticate, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const { name, description, start_date, end_date, owner_id, status } = req.body;

    // Check if user is admin or owner
    const campaign = await client.query(
      'SELECT * FROM campaigns WHERE id = $1',
      [id]
    );

    if (campaign.rows.length === 0) {
      return res.status(404).json({ message: 'Campaign not found' });
    }

    const isOwner = campaign.rows[0].owner_id === req.user.office_bearer_id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await client.query('BEGIN');

    // Update campaign
    await client.query(
      `UPDATE campaigns 
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           start_date = COALESCE($3, start_date),
           end_date = COALESCE($4, end_date),
           owner_id = COALESCE($5, owner_id),
           status = COALESCE($6, status),
           updated_at = NOW()
       WHERE id = $7`,
      [name, description, start_date, end_date, owner_id, status, id]
    );

    await client.query('COMMIT');

    res.json({ message: 'Campaign updated successfully' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update campaign error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Mark campaign as completed (Owner only)
router.post('/:id/complete', authenticate, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const { completion_description, documents } = req.body;

    // Check if user is the owner
    const campaign = await client.query(
      'SELECT * FROM campaigns WHERE id = $1',
      [id]
    );

    if (campaign.rows.length === 0) {
      return res.status(404).json({ message: 'Campaign not found' });
    }

    if (campaign.rows[0].owner_id !== req.user.office_bearer_id) {
      return res.status(403).json({ message: 'Only the task owner can mark it as completed' });
    }

    await client.query('BEGIN');

    // Update campaign status
    await client.query(
      `UPDATE campaigns 
       SET status = 'completed',
           completion_description = $1,
           updated_at = NOW()
       WHERE id = $2`,
      [completion_description, id]
    );

    // Handle completion documents
    if (documents && Array.isArray(documents)) {
      for (const doc of documents) {
        await client.query(
          `INSERT INTO campaign_documents (
            campaign_id, file_name, file_path, file_type, uploaded_by, is_completion_doc
          ) VALUES ($1, $2, $3, $4, $5, true)`,
          [id, doc.file_name, doc.file_path, doc.file_type, req.user.id]
        );
      }
    }

    // Notify admin
    const admins = await client.query("SELECT id FROM users WHERE role = 'admin'");
    for (const admin of admins.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
         VALUES ($1, $2, $3, 'task_completed', $4)`,
        [admin.id, 'Task Completed', `Task "${campaign.rows[0].name}" has been completed`, id]
      );
    }

    // Notify parent task owner if exists
    if (campaign.rows[0].parent_campaign_id) {
      const parentTask = await client.query(
        'SELECT owner_id FROM campaigns WHERE id = $1',
        [campaign.rows[0].parent_campaign_id]
      );

      if (parentTask.rows.length > 0 && parentTask.rows[0].owner_id) {
        await client.query(
          `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
           VALUES (
             (SELECT user_id FROM office_bearers WHERE id = $1),
             $2, $3, 'task_completed', $4
           )`,
          [
            parentTask.rows[0].owner_id,
            'Subtask Completed',
            `Subtask "${campaign.rows[0].name}" has been completed`,
            id
          ]
        );
      }
    }

    await client.query('COMMIT');

    res.json({ message: 'Campaign marked as completed' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Complete campaign error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Delete campaign (Admin only)
router.delete('/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query('DELETE FROM campaigns WHERE id = $1', [id]);

    res.json({ message: 'Campaign deleted successfully' });
  } catch (error) {
    console.error('Delete campaign error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;

