const { Client } = require('pg');

const clientCertify = new Client({
  connectionString: 'postgres://neondb_owner:npg_DR73gyivCXfa@ep-noisy-darkness-azrdsva7-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
});

const clientLms = new Client({
  connectionString: 'postgres://neondb_owner:npg_uOJlndhE9Dy7@ep-empty-leaf-az85xz9a-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
});

async function checkDatabase() {
  console.log("=== CHECKING CERTIFY PROCTORING DATABASE (ep-noisy-darkness) ===");
  try {
    await clientCertify.connect();
    console.log("✅ Successfully connected to Certify DB!");
    
    const countRes = await clientCertify.query("SELECT COUNT(*) FROM exam_attempts;");
    console.log(`Total exam attempts in Certify DB: ${countRes.rows[0].count}`);

    const usersRes = await clientCertify.query("SELECT id, username, full_name, role FROM users LIMIT 10;");
    console.log("Users in Certify DB:", usersRes.rows);

    const attemptsRes = await clientCertify.query(`
      SELECT ea.id, ea.candidate_id, u.username, u.full_name, e.title as exam_title, ea.score, ea.result_status, ea.created_at 
      FROM exam_attempts ea 
      LEFT JOIN users u ON ea.candidate_id = u.id 
      LEFT JOIN exams e ON ea.exam_id = e.id 
      ORDER BY ea.created_at DESC 
      LIMIT 10;
    `);
    console.log("Recent 10 attempts in Certify DB:\n", JSON.stringify(attemptsRes.rows, null, 2));

    await clientCertify.end();
  } catch (err) {
    console.error("❌ Certify DB Error:", err.message);
  }

  console.log("\n=== CHECKING LMS DATABASE (ep-empty-leaf) ===");
  try {
    await clientLms.connect();
    console.log("✅ Successfully connected to LMS DB!");

    const lmsUsers = await clientLms.query("SELECT id, username, email, full_name FROM users LIMIT 10;");
    console.log("Users in LMS DB:\n", JSON.stringify(lmsUsers.rows, null, 2));

    await clientLms.end();
  } catch (err) {
    console.error("❌ LMS DB Error:", err.message);
  }
}

checkDatabase();
