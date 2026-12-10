import bcrypt from 'bcryptjs';
import { db, initDbConnection, closeDbConnection } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrator.js';

async function main() {
  await initDbConnection();
  await runMigrations();

  // Realistic development seed data (courses are NOT auto-assigned to students)
  const existingCourses = await db.query<{ id: string }>('SELECT id FROM courses LIMIT 1');
  if (existingCourses.rows.length === 0) {
    const c1 = await db.query<{ id: string }>(
      `INSERT INTO courses (title, slug, description, instructor_name, category, duration_label, status, visibility)
       VALUES ($1, $2, $3, $4, $5, $6, 'published', 'private')
       RETURNING id`,
      [
        'Java Programming & Data Structures (Alpha Batch)',
        'java-programming-dsa-alpha',
        'Comprehensive Java programming, OOP, recursion, linked lists, trees, and graph algorithms designed for deep conceptual mastery.',
        'Acharya Vikramaditya',
        'Computer Science',
        '42 Hours',
      ]
    );
    const courseId = c1.rows[0].id;

    // Assign course to default platforms
    await db.query(
      `INSERT INTO platform_courses (platform_id, course_id, is_enabled)
       SELECT id, $1, TRUE FROM platforms ON CONFLICT DO NOTHING`,
      [courseId]
    );

    const s1 = await db.query<{ id: string }>(
      `INSERT INTO course_sections (course_id, title, description, sort_order)
       VALUES ($1, 'Section 1: Java Foundations', 'Core syntax, variables, data types, and control flow.', 1)
       RETURNING id`,
      [courseId]
    );
    const s2 = await db.query<{ id: string }>(
      `INSERT INTO course_sections (course_id, title, description, sort_order)
       VALUES ($1, 'Section 2: Control Flow & Loops', 'Decision making, iteration patterns, and problem solving.', 2)
       RETURNING id`,
      [courseId]
    );

    const f1 = await db.query<{ id: string }>(
      `INSERT INTO course_folders (course_id, section_id, title, sort_order)
       VALUES ($1, $2, 'Study Notes & Assignments', 1)
       RETURNING id`,
      [courseId, s1.rows[0].id]
    );

    await db.query(
      `INSERT INTO course_content (course_id, section_id, folder_id, title, description, content_type, sort_order, duration_seconds, is_required, text_content)
       VALUES
         ($1, $2, NULL, 'Introduction to Java & JVM', 'Architecture of JDK, JRE, and JVM explained clearly.', 'text', 1, 600, TRUE, 'Welcome to Java Programming!\n\nIn this foundational lesson, we explore how Java achieves platform independence through bytecode and the Java Virtual Machine (JVM).\n\nKey Takeaways:\n1. Source code (.java) compiles via javac into platform-neutral bytecode (.class).\n2. JVM executes bytecode using JIT compilation for near-native speed.\n3. Every Java program starts from public static void main(String[] args).'),
         ($1, $2, NULL, 'Variables & Primitive Data Types', 'Memory sizes, ranges, and type conversion rules.', 'text', 2, 900, TRUE, 'Java provides 8 primitive data types: byte, short, int, long, float, double, char, and boolean.\n\nPractice choosing the right type for memory efficiency and numerical precision.'),
         ($1, $2, $3, 'Java Foundations Reference Sheet', 'Quick summary of operators and primitive types.', 'assignment', 3, 300, TRUE, 'Assignment 1:\nWrite a Java program that takes temperature in Celsius and converts it to Fahrenheit and Kelvin using appropriate floating-point types.'),
         ($1, $4, NULL, 'Conditional Statements & Loops', 'Mastering if-else, switch, for, while, and nested loops.', 'text', 1, 1200, TRUE, 'Control flow determines the execution path of your program.\n\nReview dry-run tracing tables for nested loops before moving to recursion.')`,
      [courseId, s1.rows[0].id, f1.rows[0].id, s2.rows[0].id]
    );
  }

  // Optional demo student in development (ZERO courses assigned by default!)
  const existingStudent = await db.query<{ id: string }>('SELECT id FROM users WHERE email = $1', ['rahul@example.com']);
  if (existingStudent.rows.length === 0) {
    const hash = await bcrypt.hash('Student@1234', 12);
    const u = await db.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, role, account_status, email_verified)
       VALUES ('rahul@example.com', $1, 'student', 'active', TRUE)
       RETURNING id`,
      [hash]
    );
    await db.query(
      `INSERT INTO student_profiles (user_id, full_name, username, mobile_number)
       VALUES ($1, 'Rahul Sharma', 'rahul.gurukulsetu', '+919876543210')`,
      [u.rows[0].id]
    );
  }

  console.log('Seed completed (demo course created with 0 auto-assigned students).');
  await closeDbConnection();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
