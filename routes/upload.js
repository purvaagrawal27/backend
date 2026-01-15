import express from 'express';
import multer from 'multer';
import xlsx from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Storage config for Excel files only
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    // Ensure uploads directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

// File filter to accept only .xlsx files
const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
      file.originalname.endsWith('.xlsx')) {
    cb(null, true);
  } else {
    cb(new Error('Only .xlsx Excel files are allowed'), false);
  }
};

const upload = multer({ 
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Upload and process Excel file to create office bearers
router.post('/', upload.single('file'), async (req, res) => {
  let filePath = null;

  // Define required columns for office bearer creation
  const REQUIRED_COLUMNS = [
    'full_name_english',
    'full_name_marathi',
    'email',
    'phone',
    'gender',
    'mobile_number',
    'address',
    'birth_date',
    'religion',
    'category'
  ];

  try {
    // 1) Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({
        message: 'No file uploaded. Please upload an Excel (.xlsx) file.'
      });
    }

    filePath = req.file.path;

    // 2) Read the Excel file
    const workbook = xlsx.readFile(filePath);
    const sheetName = workbook.SheetNames[0]; // first sheet
    const worksheet = workbook.Sheets[sheetName];

    // 3) Convert to JSON rows
    const rows = xlsx.utils.sheet_to_json(worksheet);

    if (rows.length === 0) {
      fs.unlinkSync(filePath);
      return res.status(400).json({
        message: 'Excel file is empty or has no data rows.'
      });
    }

    // 4) Check that all required columns are present in the header
    const headerColumns = new Set(Object.keys(rows[0] || {}));
    const missingColumns = REQUIRED_COLUMNS.filter(col => !headerColumns.has(col));

    if (missingColumns.length > 0) {
      fs.unlinkSync(filePath);
      return res.status(400).json({
        message: 'Missing required columns in Excel file.',
        missingColumns
      });
    }

    // 5) Validate all rows first (no partial insert)
    const validationErrors = [];

    rows.forEach((row, index) => {
      const rowNumber = index + 2; // account for header row

      REQUIRED_COLUMNS.forEach((col) => {
        const value = row[col];
        if (value === undefined || value === null || String(value).trim() === '') {
          validationErrors.push(`Row ${rowNumber}: "${col}" is required and cannot be empty.`);
        }
      });
    });

    if (validationErrors.length > 0) {
      fs.unlinkSync(filePath);
      return res.status(400).json({
        message: 'Validation failed. One or more required fields are missing or empty.',
        errors: validationErrors
      });
    }

    const totalRows = rows.length;
    let insertedCount = 0;

    // 6) Insert into DB and create office bearers in a transaction
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];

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
          youtube_url
        } = row;

        // Create user
        const userResult = await client.query(
          `INSERT INTO users (email, phone, role, is_active, approval_status) 
           VALUES ($1, $2, 'office_bearer', true, 'approved') 
           RETURNING id`,
          [String(email).trim(), String(phone).trim()]
        );

        const userId = userResult.rows[0].id;

        const cleanedEducationalQualification =
          educational_qualification && String(educational_qualification).trim() !== ''
            ? String(educational_qualification).trim()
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
            userId,
            String(full_name_english).trim(),
            String(full_name_marathi).trim(),
            String(gender).trim(),
            gender_other ? String(gender_other).trim() : null,
            String(mobile_number).trim(),
            whatsapp_number ? String(whatsapp_number).trim() : null,
            String(address).trim(),
            birth_date, // should be a valid date string
            voter_id ? String(voter_id).trim() : null,
            String(religion).trim(),
            caste_english ? String(caste_english).trim() : null,
            caste_marathi ? String(caste_marathi).trim() : null,
            String(category).trim(),
            typeof is_divyang === 'boolean' ? is_divyang : false,
            String(email).trim(),
            division_id || null,
            district_id || null,
            organizational_district_id || null,
            block ? String(block).trim() : null,
            cleanedEducationalQualification,
            election_experience ? String(election_experience).trim() : null,
            facebook_url ? String(facebook_url).trim() : null,
            twitter_url ? String(twitter_url).trim() : null,
            instagram_url ? String(instagram_url).trim() : null,
            youtube_url ? String(youtube_url).trim() : null
          ]
        );

        insertedCount++;
      }

      await client.query('COMMIT');
    } catch (dbError) {
      await client.query('ROLLBACK');
      console.error('Database error during Excel import:', dbError);

      fs.unlinkSync(filePath);

      // 7) Specific DB error response
      return res.status(400).json({
        message: 'Database error while creating office bearers from Excel.',
        error: dbError.message
      });
    } finally {
      client.release();
    }

    // Clean up uploaded file after processing
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // 8) Success response
    res.status(201).json({
      message: 'Excel processing completed. Office bearers created successfully.',
      totalRows,
      inserted: insertedCount,
      skipped: 0
    });
  } catch (error) {
    // Clean up file on error
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (unlinkError) {
        console.error('Error deleting file:', unlinkError);
      }
    }

    console.error('Upload error:', error);

    // Handle specific multer/file errors
    if (error.message && error.message.includes('Only .xlsx')) {
      return res.status(400).json({
        message: error.message
      });
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        message: 'File size exceeds the 10MB limit'
      });
    }

    // 9) Generic server error
    res.status(500).json({
      message: 'Server error while processing Excel file.'
    });
  }
});

export default router;
