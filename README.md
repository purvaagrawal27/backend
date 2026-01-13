# MPCC Connect Backend

Backend API for MPCC Connect application built with Node.js, Express, and PostgreSQL.

## Setup Instructions

### Prerequisites
- Node.js (v16 or higher)
- PostgreSQL (v13 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create PostgreSQL database:
```bash
createdb mpcc_connect
```

3. Run the database schema:
```bash
psql -d mpcc_connect -f config/schema.sql
```

4. Create `.env` file:
```bash
cp .env.example .env
```

5. Update `.env` with your configuration:
- Database credentials
- JWT secret key
- Email configuration (for OTP)

### Running the Application

Development mode:
```bash
npm run dev
```

Production mode:
```bash
npm start
```

The server will start on `http://localhost:5000`

## API Endpoints

### Authentication
- `POST /api/auth/request-otp` - Request OTP for login
- `POST /api/auth/verify-otp` - Verify OTP and login
- `POST /api/auth/signup` - Submit signup request

### Office Bearers
- `GET /api/office-bearers` - Get all office bearers (Admin)
- `GET /api/office-bearers/:id` - Get single office bearer
- `POST /api/office-bearers` - Create office bearer (Admin)
- `PUT /api/office-bearers/:id` - Update office bearer
- `DELETE /api/office-bearers/:id` - Delete office bearer (Admin)
- `POST /api/office-bearers/:id/approve` - Approve/reject signup (Admin)
- `POST /api/office-bearers/:id/change-role` - Change user role (Admin)

### Campaigns/Tasks
- `GET /api/campaigns` - Get all campaigns
- `GET /api/campaigns/:id` - Get single campaign
- `POST /api/campaigns` - Create campaign
- `PUT /api/campaigns/:id` - Update campaign
- `POST /api/campaigns/:id/complete` - Mark as completed
- `DELETE /api/campaigns/:id` - Delete campaign (Admin)

### Reviews
- `GET /api/reviews` - Get all reviews
- `GET /api/reviews/my-reviews` - Get assigned reviews
- `GET /api/reviews/:id` - Get single review
- `POST /api/reviews` - Create review (Admin)
- `POST /api/reviews/:instanceId/submit` - Submit review response
- `DELETE /api/reviews/:id` - Delete review (Admin)

### Common
- `GET /api/common/divisions` - Get all divisions
- `GET /api/common/divisions/:id/districts` - Get districts by division
- `GET /api/common/districts/:id/org-districts` - Get org districts
- `GET /api/common/notifications` - Get user notifications
- `GET /api/common/options/*` - Get dropdown options

## Database Schema

The database schema is defined in `config/schema.sql` and includes:
- Users and authentication
- Office bearers profiles
- Positions (current and previous)
- Campaigns and tasks
- Reviews and submissions
- Notifications
- Geographic data (divisions, districts, org districts)

## Features

- Role-based authentication (Admin, Office Bearer)
- OTP-based login
- Office bearer management
- Hierarchical task/campaign management
- Recurring review system
- Notification system
- Profile change approval workflow
- Automated cron jobs for reviews and cleanup

