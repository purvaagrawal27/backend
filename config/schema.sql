-- MPCC Connect Database Schema

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create ENUM types
CREATE TYPE user_role AS ENUM ('admin', 'office_bearer');
CREATE TYPE gender_type AS ENUM ('female', 'male', 'transgender', 'other');
CREATE TYPE religion_type AS ENUM ('hindu', 'muslim', 'christian', 'sikh', 'buddhist', 'jain', 'parsi', 'jew', 'atheist', 'other');
CREATE TYPE category_type AS ENUM ('general', 'obc', 'sc', 'st', 'vjnt');
CREATE TYPE education_type AS ENUM ('ssc_or_below', 'hsc', 'diploma', 'bachelors', 'post_graduate');
CREATE TYPE task_status AS ENUM ('not_started', 'in_progress', 'completed');
CREATE TYPE review_frequency AS ENUM ('weekly', 'monthly');
CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected');

-- Users table (for authentication)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(10) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    role user_role NOT NULL DEFAULT 'office_bearer',
    is_active BOOLEAN DEFAULT false,
    approval_status approval_status DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- OTP table
CREATE TABLE otps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255),
    phone VARCHAR(10),
    otp VARCHAR(6) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    is_used BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Divisions table
CREATE TABLE divisions (
    id SERIAL PRIMARY KEY,
    name_english VARCHAR(100) NOT NULL,
    name_marathi VARCHAR(100) NOT NULL
);

-- Districts table
CREATE TABLE districts (
    id SERIAL PRIMARY KEY,
    division_id INTEGER REFERENCES divisions(id),
    name_english VARCHAR(100) NOT NULL,
    name_marathi VARCHAR(100) NOT NULL
);

-- Organizational Districts table
CREATE TABLE organizational_districts (
    id SERIAL PRIMARY KEY,
    district_id INTEGER REFERENCES districts(id),
    name_english VARCHAR(100) NOT NULL,
    name_marathi VARCHAR(100) NOT NULL
);

-- Office Bearers table
CREATE TABLE office_bearers (
    id UUID PRIMARY KEY,
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    
    -- Personal Details
    full_name_english VARCHAR(255) NOT NULL,
    full_name_marathi VARCHAR(255) NOT NULL,
    gender gender_type NOT NULL,
    gender_other VARCHAR(100),
    mobile_number VARCHAR(10) NOT NULL,
    whatsapp_number VARCHAR(10),
    address TEXT NOT NULL,
    birth_date DATE NOT NULL,
    voter_id VARCHAR(20),
    religion religion_type NOT NULL,
    caste_english VARCHAR(100),
    caste_marathi VARCHAR(100),
    category category_type NOT NULL,
    is_divyang BOOLEAN DEFAULT false,
    email VARCHAR(255) NOT NULL,
    
    -- Experience Details
    division_id INTEGER REFERENCES divisions(id),
    district_id INTEGER REFERENCES districts(id),
    organizational_district_id INTEGER REFERENCES organizational_districts(id),
    block VARCHAR(255),
    
    -- Optional Fields
    educational_qualification education_type,
    election_experience TEXT,
    facebook_url VARCHAR(255),
    twitter_url VARCHAR(255),
    instagram_url VARCHAR(255),
    youtube_url VARCHAR(255),
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Current Positions table
CREATE TABLE positions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    office_bearer_id UUID REFERENCES office_bearers(id) ON DELETE CASCADE,
    
    -- Position Details
    position_type VARCHAR(50) NOT NULL, -- 'committee', 'frontal', 'department', 'cell'
    committee_name VARCHAR(255),
    frontal_name VARCHAR(255),
    department_name VARCHAR(255),
    cell_name VARCHAR(255),
    
    level VARCHAR(50), -- 'state', 'district', 'block'
    level_name VARCHAR(255),
    
    position_name VARCHAR(255) NOT NULL,
    position_name_marathi VARCHAR(255),
    
    year_from INTEGER NOT NULL,
    year_to INTEGER,
    is_current BOOLEAN DEFAULT true,
    
    -- For positions that require state/district selection
    state VARCHAR(100),
    state_district VARCHAR(100),
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Profile Change Requests table
CREATE TABLE profile_change_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    office_bearer_id UUID REFERENCES office_bearers(id) ON DELETE CASCADE,
    field_name VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    status approval_status DEFAULT 'pending',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP,
    reviewed_by UUID REFERENCES users(id)
);

-- Campaigns (Tasks) table
CREATE TABLE campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    parent_campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status task_status DEFAULT 'not_started',
    owner_id UUID REFERENCES office_bearers(id),
    created_by UUID REFERENCES users(id),
    completion_description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Campaign Documents table
CREATE TABLE campaign_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_type VARCHAR(50),
    uploaded_by UUID REFERENCES users(id),
    is_completion_doc BOOLEAN DEFAULT false,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Reviews table
CREATE TABLE reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    start_date DATE NOT NULL,
    end_date DATE,
    status task_status DEFAULT 'not_started',
    frequency review_frequency NOT NULL,
    repeat_interval INTEGER NOT NULL, -- in days or weeks
    length INTEGER, -- duration in days
    reminder_days INTEGER NOT NULL, -- days before end date to send reminder
    
    -- Selection criteria
    filter_emails TEXT[], -- array of emails
    filter_divisions INTEGER[], -- array of division IDs
    filter_districts INTEGER[], -- array of district IDs
    filter_org_districts INTEGER[], -- array of org district IDs
    filter_positions TEXT[], -- array of position names
    filter_blocks TEXT[], -- array of blocks
    
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Documents table
CREATE TABLE review_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_id UUID REFERENCES reviews(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_type VARCHAR(50),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Assignments table
CREATE TABLE review_assignments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_id UUID REFERENCES reviews(id) ON DELETE CASCADE,
    office_bearer_id UUID REFERENCES office_bearers(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Instances table (for recurring reviews)
CREATE TABLE review_instances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_id UUID REFERENCES reviews(id) ON DELETE CASCADE,
    instance_start_date DATE NOT NULL,
    instance_end_date DATE NOT NULL,
    status task_status DEFAULT 'not_started',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Submissions table
CREATE TABLE review_submissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_instance_id UUID REFERENCES review_instances(id) ON DELETE CASCADE,
    office_bearer_id UUID REFERENCES office_bearers(id) ON DELETE CASCADE,
    
    -- Basic Information
    organizational_district_id INTEGER REFERENCES organizational_districts(id),
    block VARCHAR(255),
    assembly VARCHAR(255),
    district_incharge VARCHAR(255),
    assembly_incharge VARCHAR(255),
    dcc_president VARCHAR(255),
    block_president VARCHAR(255),
    report_date DATE,
    report_month_year VARCHAR(20),
    
    -- Visit Information
    constituency_visit_from DATE,
    constituency_visit_to DATE,
    constituency_days_spent INTEGER,
    district_visit_from DATE,
    district_visit_to DATE,
    district_days_spent INTEGER,
    
    -- Meetings
    total_meetings INTEGER,
    
    -- Activities and Reports
    constituency_activities TEXT,
    overall_report TEXT,
    feedback_suggestions TEXT,
    organizational_work TEXT,
    outreach_people_contact TEXT,
    protests_party_stand TEXT,
    employment_welfare TEXT,
    social_media_posts TEXT,
    media_publicity TEXT,
    future_plans TEXT,
    suggestions_issues_needs TEXT,
    
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Meeting Details table
CREATE TABLE review_meeting_details (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_submission_id UUID REFERENCES review_submissions(id) ON DELETE CASCADE,
    meeting_date DATE NOT NULL,
    place VARCHAR(255),
    attendees_count INTEGER,
    important_leaders TEXT,
    agenda_summary TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Review Meeting Documents table
CREATE TABLE review_meeting_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_meeting_id UUID REFERENCES review_meeting_details(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_type VARCHAR(50),
    doc_type VARCHAR(50), -- 'attendance', 'photo', 'other'
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Assembly Feedback table
CREATE TABLE assembly_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_submission_id UUID REFERENCES review_submissions(id) ON DELETE CASCADE,
    assembly_name VARCHAR(255) NOT NULL,
    assembly_incharge_name VARCHAR(255),
    feedback TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notifications table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50), -- 'signup_request', 'task_completed', 'review_started', 'review_reminder', 'profile_change'
    related_entity_id UUID,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_office_bearers_user_id ON office_bearers(user_id);
CREATE INDEX idx_office_bearers_division ON office_bearers(division_id);
CREATE INDEX idx_office_bearers_district ON office_bearers(district_id);
CREATE INDEX idx_positions_office_bearer ON positions(office_bearer_id);
CREATE INDEX idx_positions_current ON positions(is_current);
CREATE INDEX idx_campaigns_parent ON campaigns(parent_campaign_id);
CREATE INDEX idx_campaigns_owner ON campaigns(owner_id);
CREATE INDEX idx_campaigns_status ON campaigns(status);
CREATE INDEX idx_reviews_status ON reviews(status);
CREATE INDEX idx_review_assignments_bearer ON review_assignments(office_bearer_id);
CREATE INDEX idx_review_instances_review ON review_instances(review_id);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read);

-- Insert static data for divisions, districts, and organizational districts
INSERT INTO divisions (name_english, name_marathi) VALUES
('Kokan', 'कोकण'),
('North Maharashtra', 'उत्तर महाराष्ट्र'),
('Western Maharashtra', 'पश्चिम महाराष्ट्र'),
('Marathwada', 'मराठवाडा'),
('Amravati', 'अमरावती'),
('Nagpur', 'नागपूर');

-- Insert districts (with their division relationships)
INSERT INTO districts (division_id, name_english, name_marathi) VALUES
(1, 'Sindhudurg', 'सिंधुदुर्ग'),
(1, 'Ratnagiri', 'रत्नागिरी'),
(1, 'Raigad', 'रायगड'),
(1, 'Thane', 'ठाणे'),
(1, 'Palghar', 'पालघर'),
(2, 'Nashik', 'नाशिक'),
(2, 'Dhule', 'धुळे'),
(2, 'Nandurbar', 'नंदुरबार'),
(2, 'Ahilyanagar', 'अहिल्यानगर'),
(2, 'Jalgaon', 'जळगाव'),
(5, 'Buldhana', 'बुलढाणा'),
(5, 'Washim', 'वाशिम'),
(5, 'Akola', 'अकोला'),
(5, 'Yavatmal', 'यवतमाळ'),
(5, 'Amravati', 'अमरावती'),
(6, 'Wardha', 'वर्धा'),
(6, 'Nagpur', 'नागपूर'),
(6, 'Bhandara', 'भंडारा'),
(6, 'Gondia', 'गोंदिया'),
(6, 'Gadchiroli', 'गडचिरोली'),
(6, 'Chandrapur', 'चंद्रपूर'),
(4, 'Hingoli', 'हिंगोली'),
(4, 'Jalna', 'जालना'),
(4, 'Parbhani', 'परभणी'),
(4, 'Chatrapati Sambhaji Nagar', 'छत्रपती संभाजी नगर'),
(4, 'Dharashiv', 'धाराशिव'),
(4, 'Beed', 'बीड'),
(4, 'Nanded', 'नांदेड'),
(4, 'Latur', 'लातूर'),
(3, 'Solapur', 'सोलापूर'),
(3, 'Sangli', 'सांगली'),
(3, 'Kolhapur', 'कोल्हापूर'),
(3, 'Satara', 'सातारा'),
(3, 'Pune', 'पुणे');

-- Insert organizational districts
INSERT INTO organizational_districts (district_id, name_english, name_marathi) VALUES
(1, 'Sindhudurg', 'सिंधुदुर्ग'),
(2, 'Ratnagiri South', 'रत्नागिरी दक्षिण'),
(2, 'Ratnagiri North', 'रत्नागिरी उत्तर'),
(3, 'Raigad', 'रायगड'),
(3, 'Panvel', 'पनवेल'),
(4, 'Kalyan City', 'कल्याण शहर'),
(4, 'Ulhasnagar', 'उल्हासनगर'),
(4, 'Thane City', 'ठाणे शहर'),
(4, 'Thane Rural', 'ठाणे ग्रामीण'),
(4, 'Navi Mumbai', 'नवी मुंबई'),
(5, 'Palghar', 'पालघर'),
(4, 'Mira Bhayandar City', 'मिरा भाईंदर शहर'),
(4, 'Vasai Virar City', 'वसई विरार शहर'),
(4, 'Bhiwandi City', 'भिवंडी शहर'),
(6, 'Nashik City', 'नाशिक शहर'),
(6, 'Nashik Rural North', 'नाशिक ग्रामीण उत्तर'),
(6, 'Nashik Rural South', 'नाशिक ग्रामीण दक्षिण'),
(6, 'Malegaon City', 'मालेगाव शहर'),
(7, 'Dhule Rural', 'धुळे ग्रामीण'),
(7, 'Dhule City', 'धुळे शहर'),
(8, 'Nandurbar', 'नंदुरबार'),
(9, 'Ahilyanagar Rural', 'अहिल्यानगर ग्रामीण'),
(9, 'Ahilyanagar City', 'अहिल्यानगर शहर'),
(10, 'Jalgaon Rural', 'जळगाव ग्रामीण'),
(10, 'Jalgaon City', 'जळगाव शहर'),
(11, 'Buldhana', 'बुलढाणा'),
(12, 'Washim', 'वाशिम'),
(13, 'Akola Rural', 'अकोला ग्रामीण'),
(13, 'Akola City', 'अकोला शहर'),
(14, 'Yavatmal', 'यवतमाळ'),
(15, 'Amravati Rural', 'अमरावती ग्रामीण'),
(15, 'Amravati City', 'अमरावती शहर'),
(16, 'Wardha', 'वर्धा'),
(17, 'Nagpur Rural', 'नागपूर ग्रामीण'),
(17, 'Nagpur City', 'नागपूर शहर'),
(18, 'Bhandara', 'भंडारा'),
(19, 'Gondia', 'गोंदिया'),
(20, 'Gadchiroli', 'गडचिरोली'),
(21, 'Chandrapur Rural', 'चंद्रपूर ग्रामीण'),
(21, 'Chandrapur City', 'चंद्रपूर शहर'),
(22, 'Hingoli', 'हिंगोली'),
(23, 'Jalna Rural', 'जालना ग्रामीण'),
(23, 'Jalna City', 'जालना शहर'),
(24, 'Parbhani Rural', 'परभणी ग्रामीण'),
(24, 'Parbhani City', 'परभणी शहर'),
(25, 'Chatrapati Sambhaji Nagar City', 'छत्रपती संभाजी नगर शहर'),
(25, 'Chatrapati Sambhaji Nagar Rural', 'छत्रपती संभाजी नगर ग्रामीण'),
(26, 'Dharashiv', 'धाराशिव'),
(27, 'Beed', 'बीड'),
(28, 'Nanded City', 'नांदेड शहर'),
(28, 'Nanded South Rural', 'नांदेड दक्षिण ग्रामीण'),
(28, 'Nanded North Rural', 'नांदेड उत्तर ग्रामीण'),
(29, 'Latur Rural', 'लातूर ग्रामीण'),
(29, 'Latur City', 'लातूर शहर'),
(30, 'Solapur Rural', 'सोलापूर ग्रामीण'),
(30, 'Solapur City', 'सोलापूर शहर'),
(31, 'Sangli Rural', 'सांगली ग्रामीण'),
(31, 'Sangli-Miraj-Kupwad', 'सांगली-मिरज-कुपवाड'),
(32, 'Kolhapur Rural', 'कोल्हापूर ग्रामीण'),
(32, 'Kolhapur City', 'कोल्हापूर शहर'),
(33, 'Satara', 'सातारा'),
(34, 'Pune Rural', 'पुणे ग्रामीण'),
(34, 'Pune City', 'पुणे शहर'),
(34, 'Pimpri-Chinchwad City', 'पिंपरी-चिंचवड शहर');

