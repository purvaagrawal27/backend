import express from 'express';
import pool from '../config/database.js';
import { authenticate, authorizeAdmin } from '../middleware/auth.js';

const router = express.Router();

// Get all reviews
router.get('/', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        r.*,
        u.email as created_by_email
      FROM reviews r
      LEFT JOIN users u ON r.created_by = u.id
      ORDER BY r.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get reviews error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get reviews assigned to current user
router.get('/my-reviews', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT
        r.*,
        ra.assigned_at
      FROM reviews r
      JOIN review_assignments ra ON r.id = ra.review_id
      WHERE ra.office_bearer_id = $1
      ORDER BY r.start_date DESC`,
      [req.user.office_bearer_id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get my reviews error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single review
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT 
        r.*,
        u.email as created_by_email
      FROM reviews r
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Review not found' });
    }

    const review = result.rows[0];

    // Get documents
    const documents = await pool.query(
      'SELECT * FROM review_documents WHERE review_id = $1',
      [id]
    );
    review.documents = documents.rows;

    // Get assigned office bearers
    const assignments = await pool.query(
      `SELECT 
        ob.id,
        ob.full_name_english,
        ob.full_name_marathi,
        ob.email,
        ra.assigned_at
      FROM review_assignments ra
      JOIN office_bearers ob ON ra.office_bearer_id = ob.id
      WHERE ra.review_id = $1`,
      [id]
    );
    review.assigned_to = assignments.rows;

    // Get review instances
    const instances = await pool.query(
      `SELECT * FROM review_instances 
       WHERE review_id = $1 
       ORDER BY instance_start_date DESC`,
      [id]
    );
    review.instances = instances.rows;

    res.json(review);
  } catch (error) {
    console.error('Get review error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create review (Admin only)
router.post('/', authenticate, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const {
      name,
      description,
      start_date,
      end_date,
      frequency,
      repeat_interval,
      length,
      reminder_days,
      filter_emails,
      filter_divisions,
      filter_districts,
      filter_org_districts,
      filter_positions,
      filter_blocks,
      documents
    } = req.body;

    await client.query('BEGIN');

    // Create review
    const result = await client.query(
      `INSERT INTO reviews (
        name, description, start_date, end_date, frequency, repeat_interval,
        length, reminder_days, filter_emails, filter_divisions, filter_districts,
        filter_org_districts, filter_positions, filter_blocks, created_by, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'not_started')
      RETURNING *`,
      [
        name, description, start_date, end_date, frequency, repeat_interval,
        length, reminder_days, filter_emails, filter_divisions, filter_districts,
        filter_org_districts, filter_positions, filter_blocks, req.user.id
      ]
    );

    const reviewId = result.rows[0].id;

    // Handle documents
    if (documents && Array.isArray(documents)) {
      for (const doc of documents) {
        await client.query(
          `INSERT INTO review_documents (review_id, file_name, file_path, file_type)
           VALUES ($1, $2, $3, $4)`,
          [reviewId, doc.file_name, doc.file_path, doc.file_type]
        );
      }
    }

    // Find and assign matching office bearers
    let assignmentQuery = `
      SELECT DISTINCT ob.id
      FROM office_bearers ob
      JOIN users u ON ob.user_id = u.id
      LEFT JOIN positions p ON ob.id = p.office_bearer_id AND p.is_current = true
      WHERE u.is_active = true
    `;

    const conditions = [];
    const values = [];
    let valueIndex = 1;

    if (filter_emails && filter_emails.length > 0) {
      conditions.push(`ob.email = ANY($${valueIndex})`);
      values.push(filter_emails);
      valueIndex++;
    }

    if (filter_divisions && filter_divisions.length > 0) {
      conditions.push(`ob.division_id = ANY($${valueIndex})`);
      values.push(filter_divisions);
      valueIndex++;
    }

    if (filter_districts && filter_districts.length > 0) {
      conditions.push(`ob.district_id = ANY($${valueIndex})`);
      values.push(filter_districts);
      valueIndex++;
    }

    if (filter_org_districts && filter_org_districts.length > 0) {
      conditions.push(`ob.organizational_district_id = ANY($${valueIndex})`);
      values.push(filter_org_districts);
      valueIndex++;
    }

    if (filter_positions && filter_positions.length > 0) {
      conditions.push(`p.position_name = ANY($${valueIndex})`);
      values.push(filter_positions);
      valueIndex++;
    }

    if (filter_blocks && filter_blocks.length > 0) {
      conditions.push(`ob.block = ANY($${valueIndex})`);
      values.push(filter_blocks);
      valueIndex++;
    }

    if (conditions.length > 0) {
      assignmentQuery += ' AND (' + conditions.join(' OR ') + ')';
    }

    const matchingBearers = await client.query(assignmentQuery, values);

    // Create assignments
    for (const bearer of matchingBearers.rows) {
      await client.query(
        'INSERT INTO review_assignments (review_id, office_bearer_id) VALUES ($1, $2)',
        [reviewId, bearer.id]
      );

      // Notify assigned office bearers
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
         VALUES (
           (SELECT user_id FROM office_bearers WHERE id = $1),
           $2, $3, 'review_started', $4
         )`,
        [bearer.id, 'New Review Assigned', `You have been assigned to review: ${name}`, reviewId]
      );
    }

    // Create first review instance
    const instanceEndDate = new Date(start_date);
    instanceEndDate.setDate(instanceEndDate.getDate() + (length || 7));

    await client.query(
      `INSERT INTO review_instances (review_id, instance_start_date, instance_end_date, status)
       VALUES ($1, $2, $3, 'not_started')`,
      [reviewId, start_date, instanceEndDate]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Review created successfully',
      review: result.rows[0],
      assigned_count: matchingBearers.rows.length
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create review error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Submit review response
router.post('/:instanceId/submit', authenticate, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { instanceId } = req.params;
    const {
      organizational_district_id,
      block,
      assembly,
      district_incharge,
      assembly_incharge,
      dcc_president,
      block_president,
      report_date,
      report_month_year,
      constituency_visit_from,
      constituency_visit_to,
      constituency_days_spent,
      district_visit_from,
      district_visit_to,
      district_days_spent,
      total_meetings,
      constituency_activities,
      overall_report,
      feedback_suggestions,
      organizational_work,
      outreach_people_contact,
      protests_party_stand,
      employment_welfare,
      social_media_posts,
      media_publicity,
      future_plans,
      suggestions_issues_needs,
      meetings,
      assembly_feedbacks
    } = req.body;

    await client.query('BEGIN');

    // Create review submission
    const result = await client.query(
      `INSERT INTO review_submissions (
        review_instance_id, office_bearer_id, organizational_district_id, block,
        assembly, district_incharge, assembly_incharge, dcc_president, block_president,
        report_date, report_month_year, constituency_visit_from, constituency_visit_to,
        constituency_days_spent, district_visit_from, district_visit_to, district_days_spent,
        total_meetings, constituency_activities, overall_report, feedback_suggestions,
        organizational_work, outreach_people_contact, protests_party_stand, employment_welfare,
        social_media_posts, media_publicity, future_plans, suggestions_issues_needs
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
        $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29
      ) RETURNING id`,
      [
        instanceId, req.user.office_bearer_id, organizational_district_id, block,
        assembly, district_incharge, assembly_incharge, dcc_president, block_president,
        report_date, report_month_year, constituency_visit_from, constituency_visit_to,
        constituency_days_spent, district_visit_from, district_visit_to, district_days_spent,
        total_meetings, constituency_activities, overall_report, feedback_suggestions,
        organizational_work, outreach_people_contact, protests_party_stand, employment_welfare,
        social_media_posts, media_publicity, future_plans, suggestions_issues_needs
      ]
    );

    const submissionId = result.rows[0].id;

    // Insert meeting details
    if (meetings && Array.isArray(meetings)) {
      for (const meeting of meetings) {
        const meetingResult = await client.query(
          `INSERT INTO review_meeting_details (
            review_submission_id, meeting_date, place, attendees_count,
            important_leaders, agenda_summary
          ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [
            submissionId, meeting.meeting_date, meeting.place,
            meeting.attendees_count, meeting.important_leaders, meeting.agenda_summary
          ]
        );

        const meetingId = meetingResult.rows[0].id;

        // Insert meeting documents
        if (meeting.documents && Array.isArray(meeting.documents)) {
          for (const doc of meeting.documents) {
            await client.query(
              `INSERT INTO review_meeting_documents (
                review_meeting_id, file_name, file_path, file_type, doc_type
              ) VALUES ($1, $2, $3, $4, $5)`,
              [meetingId, doc.file_name, doc.file_path, doc.file_type, doc.doc_type]
            );
          }
        }
      }
    }

    // Insert assembly feedbacks
    if (assembly_feedbacks && Array.isArray(assembly_feedbacks)) {
      for (const feedback of assembly_feedbacks) {
        await client.query(
          `INSERT INTO assembly_feedback (
            review_submission_id, assembly_name, assembly_incharge_name, feedback
          ) VALUES ($1, $2, $3, $4)`,
          [submissionId, feedback.assembly_name, feedback.assembly_incharge_name, feedback.feedback]
        );
      }
    }

    // Update instance status
    await client.query(
      `UPDATE review_instances SET status = 'completed' WHERE id = $1`,
      [instanceId]
    );

    // Notify admins
    const admins = await client.query("SELECT id FROM users WHERE role = 'admin'");
    for (const admin of admins.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
         VALUES ($1, $2, $3, 'review_submitted', $4)`,
        [admin.id, 'Review Submitted', 'An office bearer has submitted a review', submissionId]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({ 
      message: 'Review submitted successfully',
      submission_id: submissionId
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Submit review error:', error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
});

// Get review submissions for an instance (Admin)
router.get('/instances/:instanceId/submissions', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { instanceId } = req.params;

    const result = await pool.query(
      `SELECT 
        rs.*,
        ob.full_name_english,
        ob.full_name_marathi,
        ob.email,
        od.name_english as org_district_name
      FROM review_submissions rs
      JOIN office_bearers ob ON rs.office_bearer_id = ob.id
      LEFT JOIN organizational_districts od ON rs.organizational_district_id = od.id
      WHERE rs.review_instance_id = $1
      ORDER BY rs.submitted_at DESC`,
      [instanceId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get review submissions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get specific submission details
router.get('/submissions/:submissionId', authenticate, async (req, res) => {
  try {
    const { submissionId } = req.params;

    const result = await pool.query(
      `SELECT 
        rs.*,
        ob.full_name_english,
        ob.full_name_marathi,
        ob.email
      FROM review_submissions rs
      JOIN office_bearers ob ON rs.office_bearer_id = ob.id
      WHERE rs.id = $1`,
      [submissionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    const submission = result.rows[0];

    // Get meeting details
    const meetings = await pool.query(
      `SELECT * FROM review_meeting_details WHERE review_submission_id = $1`,
      [submissionId]
    );

    for (let meeting of meetings.rows) {
      const documents = await pool.query(
        `SELECT * FROM review_meeting_documents WHERE review_meeting_id = $1`,
        [meeting.id]
      );
      meeting.documents = documents.rows;
    }

    submission.meetings = meetings.rows;

    // Get assembly feedbacks
    const feedbacks = await pool.query(
      `SELECT * FROM assembly_feedback WHERE review_submission_id = $1`,
      [submissionId]
    );
    submission.assembly_feedbacks = feedbacks.rows;

    res.json(submission);
  } catch (error) {
    console.error('Get submission details error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete review (Admin only)
router.delete('/:id', authenticate, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query('DELETE FROM reviews WHERE id = $1', [id]);

    res.json({ message: 'Review deleted successfully' });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;

