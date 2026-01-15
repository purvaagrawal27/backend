import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cron from 'node-cron';
import authRoutes from './routes/auth.js';
import officeBearerRoutes from './routes/officeBearers.js';
import campaignRoutes from './routes/campaigns.js';
import reviewRoutes from './routes/reviews.js';
import commonRoutes from './routes/common.js';
import masterDataRoutes from './routes/masterData.js';
import uploadRoutes from './routes/upload.js';
import { cleanupExpiredOTPs } from './utils/otpService.js';
import pool from './config/database.js';

dotenv.config();

const app = express();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/office-bearers', officeBearerRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/common', commonRoutes);
app.use('/api/master', masterDataRoutes);
app.use('/api/upload', uploadRoutes);


// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'MPCC Connect API is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Cleanup expired OTPs every hour
cron.schedule('0 * * * *', async () => {
  try {
    await cleanupExpiredOTPs();
    console.log('Cleaned up expired OTPs');
  } catch (error) {
    console.error('Error cleaning up OTPs:', error);
  }
});

// Cron job to create new review instances and send reminders
cron.schedule('0 0 * * *', async () => {
  try {
    console.log('Running review instance cron job...');

    // Get active reviews
    const reviews = await pool.query(
      "SELECT * FROM reviews WHERE status != 'completed'"
    );

    for (const review of reviews.rows) {
      // Get the latest instance
      const latestInstance = await pool.query(
        `SELECT * FROM review_instances 
         WHERE review_id = $1 
         ORDER BY instance_end_date DESC 
         LIMIT 1`,
        [review.id]
      );

      if (latestInstance.rows.length > 0) {
        const lastInstance = latestInstance.rows[0];
        const today = new Date();
        const endDate = new Date(lastInstance.instance_end_date);

        // Check if we need to create a new instance
        const daysSinceEnd = Math.floor((today - endDate) / (1000 * 60 * 60 * 24));
        
        if (daysSinceEnd >= review.repeat_interval) {
          // Create new instance
          const newStartDate = new Date(today);
          const newEndDate = new Date(today);
          newEndDate.setDate(newEndDate.getDate() + (review.length || 7));

          await pool.query(
            `INSERT INTO review_instances (review_id, instance_start_date, instance_end_date, status)
             VALUES ($1, $2, $3, 'not_started')`,
            [review.id, newStartDate, newEndDate]
          );

          // Notify assigned office bearers
          const assignments = await pool.query(
            'SELECT office_bearer_id FROM review_assignments WHERE review_id = $1',
            [review.id]
          );

          for (const assignment of assignments.rows) {
            await pool.query(
              `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
               VALUES (
                 (SELECT user_id FROM office_bearers WHERE id = $1),
                 $2, $3, 'review_started', $4
               )`,
              [
                assignment.office_bearer_id,
                'New Review Period Started',
                `A new period for review "${review.name}" has started`,
                review.id
              ]
            );
          }
        }

        // Check for reminders
        const daysUntilEnd = Math.floor((endDate - today) / (1000 * 60 * 60 * 24));
        
        if (daysUntilEnd === review.reminder_days && lastInstance.status !== 'completed') {
          // Send reminders
          const assignments = await pool.query(
            'SELECT office_bearer_id FROM review_assignments WHERE review_id = $1',
            [review.id]
          );

          for (const assignment of assignments.rows) {
            await pool.query(
              `INSERT INTO notifications (user_id, title, message, type, related_entity_id)
               VALUES (
                 (SELECT user_id FROM office_bearers WHERE id = $1),
                 $2, $3, 'review_reminder', $4
               )`,
              [
                assignment.office_bearer_id,
                'Review Deadline Reminder',
                `Reminder: Review "${review.name}" is due in ${review.reminder_days} days`,
                review.id
              ]
            );
          }
        }
      }
    }

    console.log('Review instance cron job completed');
  } catch (error) {
    console.error('Error in review instance cron job:', error);
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

export default app;

