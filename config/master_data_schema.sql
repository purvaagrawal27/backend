-- Master Data Tables for Organization Management
-- These tables allow admin to manage organizations, positions, states, and districts through UI

-- Organization Types (Committees, Frontals, Departments, Cells)
CREATE TABLE IF NOT EXISTS organization_types (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  name_marathi VARCHAR(100),
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL
);

-- Sub-Organizations (MPCC, DCC, Youth Congress, etc.)
CREATE TABLE IF NOT EXISTS sub_organizations (
  id SERIAL PRIMARY KEY,
  organization_type_id INTEGER REFERENCES organization_types(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  name_marathi VARCHAR(200),
  code VARCHAR(50) UNIQUE,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL
);

-- Positions (President, Secretary, etc.)
CREATE TABLE IF NOT EXISTS master_positions (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  name_marathi VARCHAR(200),
  code VARCHAR(50) UNIQUE,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL
);

-- States
CREATE TABLE IF NOT EXISTS master_states (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  code VARCHAR(10) UNIQUE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL
);

-- Districts
CREATE TABLE IF NOT EXISTS master_districts (
  id SERIAL PRIMARY KEY,
  state_id INTEGER REFERENCES master_states(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(50),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  UNIQUE(state_id, name)
);

-- Create indexes for better performance
CREATE INDEX idx_sub_orgs_type ON sub_organizations(organization_type_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_districts_state ON master_districts(state_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_org_types_active ON organization_types(is_active) WHERE deleted_at IS NULL;
CREATE INDEX idx_positions_active ON master_positions(is_active) WHERE deleted_at IS NULL;

-- Insert default organization types
INSERT INTO organization_types (name, name_marathi, display_order) VALUES
('Committees', 'समित्या', 1),
('Frontals', 'आघाड्या', 2),
('Departments', 'विभाग', 3),
('Cells', 'प्रकोष्ठ', 4)
ON CONFLICT (name) DO NOTHING;

-- Insert default sub-organizations
WITH org_type_ids AS (
  SELECT id, name FROM organization_types
)
INSERT INTO sub_organizations (organization_type_id, name, name_marathi, code, display_order) 
SELECT 
  ot.id,
  sub.name,
  sub.name_marathi,
  sub.code,
  sub.display_order
FROM org_type_ids ot
CROSS JOIN LATERAL (
  VALUES
    ('Maharashtra Pradesh Congress Committee (MPCC)', 'महाराष्ट्र प्रदेश कॉंग्रेस कमिटी', 'mpcc', 1),
    ('District Congress Committee (DCC)', 'जिल्हा कॉंग्रेस कमिटी', 'dcc', 2),
    ('Block Congress Committee (BCC)', 'ब्लॉक कॉंग्रेस कमिटी', 'bcc', 3)
) AS sub(name, name_marathi, code, display_order)
WHERE ot.name = 'Committees'

UNION ALL

SELECT 
  ot.id,
  sub.name,
  sub.name_marathi,
  sub.code,
  sub.display_order
FROM org_type_ids ot
CROSS JOIN LATERAL (
  VALUES
    ('All India Mahila Congress', 'अखिल भारतीय महिला कॉंग्रेस', 'mahila_congress', 1),
    ('Maharashtra Youth Congress', 'महाराष्ट्र प्रदेश युवक कॉंग्रेस', 'youth_congress', 2),
    ('NSUI', 'एन एस यू आय', 'nsui', 3)
) AS sub(name, name_marathi, code, display_order)
WHERE ot.name = 'Frontals'

UNION ALL

SELECT 
  ot.id,
  sub.name,
  sub.name_marathi,
  sub.code,
  sub.display_order
FROM org_type_ids ot
CROSS JOIN LATERAL (
  VALUES
    ('Research', 'संशोधन', 'research', 1),
    ('Training', 'प्रशिक्षण', 'training', 2),
    ('Economics', 'अर्थशास्त्र', 'economics', 3),
    ('Employment', 'रोजगार', 'employment', 4),
    ('Social Media', 'सोशल मीडिया', 'social_media', 5)
) AS sub(name, name_marathi, code, display_order)
WHERE ot.name = 'Departments'

UNION ALL

SELECT 
  ot.id,
  sub.name,
  sub.name_marathi,
  sub.code,
  sub.display_order
FROM org_type_ids ot
CROSS JOIN LATERAL (
  VALUES
    ('Minorities', 'अल्पसंख्याक', 'minorities', 1),
    ('Scheduled Castes', 'अनुसूचित जाती', 'scheduled_castes', 2),
    ('Adivasi Congress', 'आदिवासी कॉंग्रेस', 'adivasi_congress', 3),
    ('Other Backward Classes', 'इतर मागासवर्गीय', 'obc', 4)
) AS sub(name, name_marathi, code, display_order)
WHERE ot.name = 'Cells'
ON CONFLICT (code) DO NOTHING;

-- Insert default positions
INSERT INTO master_positions (name, name_marathi, code, display_order) VALUES
('President', 'अध्यक्ष', 'president', 1),
('Working President', 'कार्यकारी अध्यक्ष', 'working_president', 2),
('Senior Vice President', 'वरिष्ठ उपाध्यक्ष', 'senior_vice_president', 3),
('Vice President', 'उपाध्यक्ष', 'vice_president', 4),
('Senior Spokesperson', 'वरिष्ठ प्रवक्ता', 'senior_spokesperson', 5),
('General Secretary', 'सरचिटणीस', 'general_secretary', 6),
('Secretary', 'सचिव', 'secretary', 7),
('Media Coordinator', 'माध्यम समन्वयक', 'media_coordinator', 8),
('Spokesperson', 'प्रवक्ता', 'spokesperson', 9),
('Media Panelist', 'माध्यम पॅनलिस्ट', 'media_panelist', 10),
('District In-charge', 'जिल्हा प्रभारी', 'district_incharge', 11),
('Assembly In-charge', 'विधानसभा प्रभारी', 'assembly_incharge', 12),
('Treasurer', 'कोषाध्यक्ष/ खजिनदार', 'treasurer', 13),
('Co-Treasurer', 'सह-कोषाध्यक्ष/ सह-खजिनदार', 'co_treasurer', 14),
('Organizer', 'संघटक', 'organizer', 15),
('Member', 'सदस्य', 'member', 16),
('Special Invitee', 'विशेष निमंत्रित', 'special_invitee', 17),
('Office General Secretary', 'कार्यालय सरचिटणीस', 'office_general_secretary', 18),
('Office Secretary', 'कार्यालय सचिव', 'office_secretary', 19)
ON CONFLICT (code) DO NOTHING;

-- Insert Indian States
INSERT INTO master_states (name, code) VALUES
('Andhra Pradesh', 'AP'),
('Arunachal Pradesh', 'AR'),
('Assam', 'AS'),
('Bihar', 'BR'),
('Chhattisgarh', 'CG'),
('Goa', 'GA'),
('Gujarat', 'GJ'),
('Haryana', 'HR'),
('Himachal Pradesh', 'HP'),
('Jharkhand', 'JH'),
('Karnataka', 'KA'),
('Kerala', 'KL'),
('Madhya Pradesh', 'MP'),
('Maharashtra', 'MH'),
('Manipur', 'MN'),
('Meghalaya', 'ML'),
('Mizoram', 'MZ'),
('Nagaland', 'NL'),
('Odisha', 'OR'),
('Punjab', 'PB'),
('Rajasthan', 'RJ'),
('Sikkim', 'SK'),
('Tamil Nadu', 'TN'),
('Telangana', 'TG'),
('Tripura', 'TR'),
('Uttar Pradesh', 'UP'),
('Uttarakhand', 'UK'),
('West Bengal', 'WB'),
('Andaman and Nicobar Islands', 'AN'),
('Chandigarh', 'CH'),
('Dadra and Nagar Haveli and Daman and Diu', 'DH'),
('Delhi', 'DL'),
('Jammu and Kashmir', 'JK'),
('Ladakh', 'LA'),
('Lakshadweep', 'LD'),
('Puducherry', 'PY')
ON CONFLICT (name) DO NOTHING;

-- Insert Maharashtra Districts
WITH maharashtra AS (
  SELECT id FROM master_states WHERE name = 'Maharashtra'
)
INSERT INTO master_districts (state_id, name, code)
SELECT 
  m.id,
  d.name,
  d.code
FROM maharashtra m
CROSS JOIN LATERAL (
  VALUES
    ('Ahmednagar', 'AHM'),
    ('Akola', 'AKO'),
    ('Amravati', 'AMR'),
    ('Aurangabad', 'AUR'),
    ('Beed', 'BED'),
    ('Bhandara', 'BHA'),
    ('Buldhana', 'BUL'),
    ('Chandrapur', 'CHA'),
    ('Dhule', 'DHU'),
    ('Gadchiroli', 'GAD'),
    ('Gondia', 'GON'),
    ('Hingoli', 'HIN'),
    ('Jalgaon', 'JAL'),
    ('Jalna', 'JLN'),
    ('Kolhapur', 'KOL'),
    ('Latur', 'LAT'),
    ('Mumbai City', 'MUM'),
    ('Mumbai Suburban', 'MUS'),
    ('Nagpur', 'NAG'),
    ('Nanded', 'NAN'),
    ('Nandurbar', 'NDU'),
    ('Nashik', 'NAS'),
    ('Osmanabad', 'OSM'),
    ('Palghar', 'PAL'),
    ('Parbhani', 'PAR'),
    ('Pune', 'PUN'),
    ('Raigad', 'RAI'),
    ('Ratnagiri', 'RAT'),
    ('Sangli', 'SAN'),
    ('Satara', 'SAT'),
    ('Sindhudurg', 'SIN'),
    ('Solapur', 'SOL'),
    ('Thane', 'THA'),
    ('Wardha', 'WAR'),
    ('Washim', 'WAS'),
    ('Yavatmal', 'YAV')
) AS d(name, code)
ON CONFLICT (state_id, name) DO NOTHING;

-- Add comments for documentation
COMMENT ON TABLE organization_types IS 'Master table for organization types (Committees, Frontals, Departments, Cells)';
COMMENT ON TABLE sub_organizations IS 'Master table for specific organizations under each type';
COMMENT ON TABLE master_positions IS 'Master table for all position types';
COMMENT ON TABLE master_states IS 'Master table for Indian states and union territories';
COMMENT ON TABLE master_districts IS 'Master table for districts in each state';

COMMENT ON COLUMN organization_types.deleted_at IS 'Soft delete timestamp - NULL means active';
COMMENT ON COLUMN sub_organizations.deleted_at IS 'Soft delete timestamp - NULL means active';
COMMENT ON COLUMN master_positions.deleted_at IS 'Soft delete timestamp - NULL means active';
COMMENT ON COLUMN master_states.deleted_at IS 'Soft delete timestamp - NULL means active';
COMMENT ON COLUMN master_districts.deleted_at IS 'Soft delete timestamp - NULL means active';

