import fs from 'fs';
import pool from './config/database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function initializeMasterData() {
  const client = await pool.connect();
  
  try {
    console.log('📦 Initializing Master Data Tables...\n');
    
    // Read the SQL file
    const sqlFile = join(__dirname, 'config', 'master_data_schema.sql');
    const sql = fs.readFileSync(sqlFile, 'utf8');
    
    // Execute the SQL
    await client.query(sql);
    
    console.log('✅ Master Data Tables Created Successfully!');
    console.log('✅ Organization Types Initialized');
    console.log('✅ Sub-Organizations Initialized');
    console.log('✅ Positions Initialized');
    console.log('✅ States Initialized');
    console.log('✅ Districts (Maharashtra) Initialized\n');
    
    // Verify data
    const orgTypesCount = await client.query('SELECT COUNT(*) FROM organization_types WHERE deleted_at IS NULL');
    const subOrgsCount = await client.query('SELECT COUNT(*) FROM sub_organizations WHERE deleted_at IS NULL');
    const positionsCount = await client.query('SELECT COUNT(*) FROM master_positions WHERE deleted_at IS NULL');
    const statesCount = await client.query('SELECT COUNT(*) FROM master_states WHERE deleted_at IS NULL');
    const districtsCount = await client.query('SELECT COUNT(*) FROM master_districts WHERE deleted_at IS NULL');
    
    console.log('📊 Summary:');
    console.log(`   Organization Types: ${orgTypesCount.rows[0].count}`);
    console.log(`   Sub-Organizations: ${subOrgsCount.rows[0].count}`);
    console.log(`   Positions: ${positionsCount.rows[0].count}`);
    console.log(`   States: ${statesCount.rows[0].count}`);
    console.log(`   Districts: ${districtsCount.rows[0].count}\n`);
    
    console.log('🎉 Master Data Initialization Complete!\n');
    
  } catch (error) {
    console.error('❌ Error initializing master data:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run the initialization
initializeMasterData()
  .then(() => {
    console.log('✅ Process completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Process failed:', error);
    process.exit(1);
  });

