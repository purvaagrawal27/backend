import express from 'express';
import pool from '../config/database.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Get all divisions
router.get('/divisions', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM divisions ORDER BY name_english'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get divisions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get districts by division
router.get('/divisions/:divisionId/districts', async (req, res) => {
  try {
    const { divisionId } = req.params;
    const result = await pool.query(
      'SELECT * FROM districts WHERE division_id = $1 ORDER BY name_english',
      [divisionId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get districts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get organizational districts by district
router.get('/districts/:districtId/org-districts', async (req, res) => {
  try {
    const { districtId } = req.params;
    const result = await pool.query(
      'SELECT * FROM organizational_districts WHERE district_id = $1 ORDER BY name_english',
      [districtId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get org districts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all notifications for current user
router.get('/notifications', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 50`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Mark notification as read
router.put('/notifications/:id/read', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(
      'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Mark all notifications as read
router.put('/notifications/read-all', authenticate, async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1',
      [req.user.id]
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get unread notification count
router.get('/notifications/unread-count', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user.id]
    );
    res.json({ count: parseInt(result.rows[0].count) });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Static data endpoints for dropdown options
router.get('/options/committees', (req, res) => {
  res.json([
    { value: 'mpcc', label_en: 'Maharashtra Pradesh Congress Committee (MPCC)', label_mr: 'महाराष्ट्र प्रदेश कॉंग्रेस कमिटी' },
    { value: 'dcc', label_en: 'District Congress Committee (DCC)', label_mr: 'जिल्हा कॉंग्रेस कमिटी' },
    { value: 'bcc', label_en: 'Block Congress Committee (BCC)', label_mr: 'ब्लॉक कॉंग्रेस कमिटी' }
  ]);
});

router.get('/options/frontals', (req, res) => {
  res.json([
    { value: 'mahila_congress', label_en: 'All India Mahila Congress', label_mr: 'अखिल भारतीय महिला कॉंग्रेस' },
    { value: 'youth_congress', label_en: 'Maharashtra Youth Congress', label_mr: 'महाराष्ट्र प्रदेश युवक कॉंग्रेस' },
    { value: 'nsui', label_en: 'NSUI', label_mr: 'एन एस यू आय' }
  ]);
});

router.get('/options/departments', (req, res) => {
  res.json([
    { value: 'research', label_en: 'Research', label_mr: 'संशोधन' },
    { value: 'training', label_en: 'Training', label_mr: 'प्रशिक्षण' },
    { value: 'economics', label_en: 'Economics', label_mr: 'अर्थशास्त्र' },
    { value: 'employment', label_en: 'Employment', label_mr: 'रोजगार' },
    { value: 'social_media', label_en: 'Social Media', label_mr: 'सोशल मीडिया' }
  ]);
});

router.get('/options/cells', (req, res) => {
  res.json([
    { value: 'minorities', label_en: 'Minorities', label_mr: 'अल्पसंख्याक' },
    { value: 'scheduled_castes', label_en: 'Scheduled Castes', label_mr: 'अनुसूचित जाती' },
    { value: 'adivasi_congress', label_en: 'Adivasi Congress', label_mr: 'आदिवासी कॉंग्रेस' },
    { value: 'obc', label_en: 'Other Backward Classes', label_mr: 'इतर मागासवर्गीय' }
  ]);
});

router.get('/options/positions', (req, res) => {
  res.json([
    { value: 'president', label_en: 'President', label_mr: 'अध्यक्ष' },
    { value: 'working_president', label_en: 'Working President', label_mr: 'कार्यकारी अध्यक्ष' },
    { value: 'senior_vice_president', label_en: 'Senior Vice President', label_mr: 'वरिष्ठ उपाध्यक्ष' },
    { value: 'vice_president', label_en: 'Vice President', label_mr: 'उपाध्यक्ष' },
    { value: 'senior_spokesperson', label_en: 'Senior Spokesperson', label_mr: 'वरिष्ठ प्रवक्ता' },
    { value: 'general_secretary', label_en: 'General Secretary', label_mr: 'सरचिटणीस' },
    { value: 'secretary', label_en: 'Secretary', label_mr: 'सचिव' },
    { value: 'media_coordinator', label_en: 'Media Coordinator', label_mr: 'माध्यम समन्वयक' },
    { value: 'spokesperson', label_en: 'Spokesperson', label_mr: 'प्रवक्ता' },
    { value: 'media_panelist', label_en: 'Media Panelist', label_mr: 'माध्यम पॅनलिस्ट' },
    { value: 'district_incharge', label_en: 'District In-charge', label_mr: 'जिल्हा प्रभारी' },
    { value: 'assembly_incharge', label_en: 'Assembly In-charge', label_mr: 'विधानसभा प्रभारी' },
    { value: 'treasurer', label_en: 'Treasurer', label_mr: 'कोषाध्यक्ष/ खजिनदार' },
    { value: 'co_treasurer', label_en: 'Co-Treasurer', label_mr: 'सह-कोषाध्यक्ष/ सह-खजिनदार' },
    { value: 'organizer', label_en: 'Organizer', label_mr: 'संघटक' },
    { value: 'member', label_en: 'Member', label_mr: 'सदस्य' },
    { value: 'special_invitee', label_en: 'Special Invitee', label_mr: 'विशेष निमंत्रित' },
    { value: 'office_general_secretary', label_en: 'Office General Secretary', label_mr: 'कार्यालय सरचिटणीस' },
    { value: 'office_secretary', label_en: 'Office Secretary', label_mr: 'कार्यालय सचिव' }
  ]);
});

// Get Indian states
router.get('/options/states', (req, res) => {
  res.json([
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
    'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'
  ]);
});

export default router;

