import { sqlite, db, initializeDatabase } from './index.js';
import { jobs, jobSources, resumes, candidateProfiles, matchResults, applications, applicationHistory, settings } from './schema.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';

function hashDesc(text: string): string {
  return crypto.createHash('sha256').update(text.trim().toLowerCase()).digest('hex');
}

export function seedData() {
  initializeDatabase();

  const existingJobs = sqlite.prepare('SELECT COUNT(*) as count FROM jobs').get() as { count: number };
  if (existingJobs.count > 0) {
    logger.info(`Database already contains ${existingJobs.count} jobs. Skipping seed.`);
    return;
  }

  logger.info('Seeding database with realistic fresher, internship, and PSU jobs...');
  const now = new Date();
  const todayStr = now.toISOString();

  // Helper for dates in future/past
  const addDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();
  const subDays = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

  // 1. Seed Active Resume
  const resumeId = 'res_sample_fresher_01';
  const resumeText = `
ADITYA NAIR
Email: aditya.nair.dev@gmail.com | Phone: +91 98765 43210
Location: Bengaluru, India | GitHub: github.com/adityanair | LinkedIn: linkedin.com/in/adityanair-it

EDUCATION
B.Tech in Information Technology | College of Engineering, 2021 – 2025 (Final Year)
CGPA: 8.7 / 10.0 | Relevant Coursework: Data Structures & Algorithms, Database Systems, Web Technologies, Cloud Computing, Operating Systems, Computer Networks.

TECHNICAL SKILLS
Languages: TypeScript, JavaScript, Python, Java, SQL, C++
Frontend: React.js, Next.js, HTML5, CSS3, Tailwind CSS, Redux Toolkit
Backend: Node.js, Express.js, REST APIs, GraphQL, FastAPI
Databases: PostgreSQL, MySQL, SQLite, MongoDB, Redis
DevOps & Tools: Git, Docker, AWS (S3, EC2, Lambda), Linux, Postman, Jest, CI/CD GitHub Actions

PROJECTS
1. Distributed Job Hunter & AI Matcher (React, Node.js, TypeScript, SQLite, Anthropic API)
- Developed an automated full-stack job intelligence platform aggregating tech roles across 5+ sources.
- Implemented real-time resume extraction, weighted evaluation heuristics, and automated deduplication pipelines.
- Integrated SQLite database with Drizzle ORM and custom reactive polling.

2. Cloud-Native E-Commerce Microservices (Python, FastAPI, Docker, PostgreSQL, Redis)
- Architected modular microservices for product catalog, authentication (JWT), and order processing.
- Containerized services with Docker Compose; achieved 99.8% test coverage with PyTest.
- Deployed on AWS EC2 with NGINX reverse proxy and automated SSL certificates.

3. Real-Time Collaborative Code Editor (React, Node.js, WebSockets, Redis)
- Built interactive multi-user editor supporting live cursor synchronization and syntax highlighting.
- Handled concurrency using Operational Transformation (OT) patterns.

EXPERIENCE & INTERNSHIPS
Software Engineering Intern | Zylotech Solutions, Bengaluru (June 2024 – Aug 2024)
- Developed responsive customer dashboard components in React and TypeScript used by 12,000+ daily active users.
- Optimized REST API endpoints reducing p95 latency from 450ms to 180ms.
- Wrote automated unit and integration tests using Jest and React Testing Library.

CERTIFICATIONS
- AWS Certified Cloud Practitioner (2024)
- Meta Front-End Developer Professional Certificate (Coursera, 2023)
  `.trim();

  sqlite.prepare(`
    INSERT INTO resumes (id, filename, original_path, mime_type, file_size, extracted_text, version, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    resumeId,
    'Aditya_Nair_IT_FinalYear_Resume.pdf',
    '/uploads/Aditya_Nair_IT_FinalYear_Resume.pdf',
    'application/pdf',
    128450,
    resumeText,
    1,
    1,
    subDays(5)
  );

  // Candidate Profile
  const profileId = 'prof_sample_01';
  sqlite.prepare(`
    INSERT INTO candidate_profiles (
      id, resume_id, name, email, phone, location, summary, skills, education, experience, projects, certifications, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    profileId,
    resumeId,
    'Aditya Nair',
    'aditya.nair.dev@gmail.com',
    '+91 98765 43210',
    'Bengaluru, Karnataka, India',
    'Final year B.Tech IT engineering student with hands-on experience building full-stack web applications, REST APIs, and cloud deployments. Strong fundamentals in Data Structures, React, Node.js, TypeScript, and SQL.',
    JSON.stringify(['React', 'Node.js', 'TypeScript', 'JavaScript', 'Python', 'SQL', 'PostgreSQL', 'Docker', 'AWS', 'REST APIs', 'Git', 'Linux']),
    JSON.stringify(['B.Tech in Information Technology (2021-2025), CGPA: 8.7/10.0']),
    JSON.stringify(['Software Engineering Intern at Zylotech Solutions (3 months)']),
    JSON.stringify(['Distributed Job Hunter & AI Matcher', 'Cloud-Native E-Commerce Microservices', 'Real-Time Collaborative Code Editor']),
    JSON.stringify(['AWS Certified Cloud Practitioner', 'Meta Front-End Developer Professional Certificate']),
    subDays(5),
    todayStr
  );

  // Seed Vacancies
  const sampleJobs = [
    {
      id: 'job_001_cred_grad',
      title: 'Graduate Software Engineer (Frontend / Full Stack)',
      company: 'CRED',
      companyNormalized: 'cred',
      location: 'Bengaluru, India',
      locationNormalized: 'bengaluru india',
      workArrangement: 'hybrid',
      employmentType: 'full-time',
      isInternship: 0,
      isGovernment: 0,
      fresherEligible: 1,
      salaryMin: 1400000,
      salaryMax: 1800000,
      salaryCurrency: 'INR',
      stipend: null,
      description: `About CRED:
CRED is a members-only club that rewards individuals for their financial responsibility.

Role Overview:
We are looking for Graduate Software Engineers (Class of 2024 / 2025) who are passionate about building delightful, high-scale consumer applications. You will work alongside senior engineers to design frontend interfaces, high-throughput microservices, and reactive user experiences.

Key Responsibilities:
- Build modular, high-performance web components using React, TypeScript, and modern CSS.
- Collaborate with backend engineers to integrate REST and GraphQL endpoints.
- Ensure cross-browser compatibility and maintain sub-second response times.
- Participate in code reviews, automated testing, and CI/CD releases.

Required Qualifications:
- B.Tech/B.E in Computer Science, Information Technology, or related discipline (2024/2025 batch).
- Strong proficiency in JavaScript/TypeScript, React, HTML5, and CSS.
- Solid understanding of Data Structures, Algorithms, and Object-Oriented Design.
- Familiarity with Git, REST APIs, and asynchronous programming.`,
      applicationUrl: 'https://careers.cred.club/jobs/grad-swe-2025',
      applicationUrlType: 'company_careers',
      applicationUrlVerified: 1,
      postedDate: subDays(2),
      applicationDeadline: addDays(25),
      sources: [
        { type: 'company_career', name: 'CRED Careers', url: 'https://careers.cred.club/jobs/grad-swe-2025' },
        { type: 'linkedin', name: 'LinkedIn Jobs', url: 'https://linkedin.com/jobs/view/cred-grad-swe-99182' }
      ],
      match: {
        score: 88,
        reqSkill: 92,
        prefSkill: 80,
        exp: 85,
        edu: 95,
        proj: 90,
        verdict: 'strong_match',
        missing: ['GraphQL production experience'],
        gaps: ['React Native knowledge'],
        dealBreakers: [],
        evidence: [
          'Strong proficiency in React, TypeScript, and modern CSS demonstrated in project portfolio.',
          'B.Tech IT 2025 graduation year matches the eligibility criteria exactly.',
          'Internship experience building React components with 12,000+ daily active users.'
        ],
        explanation: 'Excellent fit for your skill profile and graduation year. Your full-stack TypeScript background, React internship, and project evidence align directly with CRED requirements.',
        suggestedPrep: ['Brush up on GraphQL query optimization', 'Prepare for DSA coding rounds (Trees, Dynamic Programming)']
      }
    },
    {
      id: 'job_002_isro_sc',
      title: 'Scientist / Engineer ‘SC’ (Computer Science & IT)',
      company: 'ISRO (Indian Space Research Organisation)',
      companyNormalized: 'isro',
      location: 'Bengaluru / Thiruvananthapuram, India',
      locationNormalized: 'bengaluru thiruvananthapuram india',
      workArrangement: 'onsite',
      employmentType: 'full-time',
      isInternship: 0,
      isGovernment: 1,
      fresherEligible: 1,
      salaryMin: 950000,
      salaryMax: 1250000,
      salaryCurrency: 'INR',
      stipend: 'Level 10 (Rs. 56,100/- Basic + DA, HRA, Transport Allowance)',
      governmentOrg: 'ISRO / Department of Space, Government of India',
      notificationNumber: 'ISRO:ICRB:02(CS):2025',
      applicationFee: 'Rs. 250 (Exempted for Women/SC/ST/PwBD)',
      examProcess: 'Written Test (Computer Based) followed by Technical Interview (1:5 ratio)',
      ageCriteria: '18 to 28 years as of closing date (Age relaxation applicable as per Govt norms)',
      officialNotificationUrl: 'https://www.isro.gov.in/media_isro/pdf/recruitment/Scientist_SC_CS_2025.pdf',
      description: `INDIAN SPACE RESEARCH ORGANISATION
Recruitment of Scientist/Engineer 'SC' in Computer Science discipline.

Vacancies are available at VSSC, URSC, SAC, and ISTRAC centres.

Eligibility:
BE/B.Tech or equivalent in Computer Science / Information Technology with an aggregate minimum of 65% marks or CGPA 6.84/10. Final year students are eligible provided proof of passing is produced before interview.

Job Duties:
Development of mission flight software, telemetry processing systems, ground station networking, satellite payload data handling, and mission simulation.`,
      applicationUrl: 'https://www.isro.gov.in/careers',
      applicationUrlType: 'official_gov',
      applicationUrlVerified: 1,
      postedDate: subDays(4),
      applicationDeadline: addDays(18),
      sources: [
        { type: 'government', name: 'ISRO Official Portal', url: 'https://www.isro.gov.in/careers' },
        { type: 'government', name: 'National Career Service (NCS)', url: 'https://www.ncs.gov.in/isro-recruitment-2025' }
      ],
      match: {
        score: 82,
        reqSkill: 85,
        prefSkill: 75,
        exp: 80,
        edu: 100,
        proj: 80,
        verdict: 'good_match',
        missing: ['Operating Systems kernel / embedded software background'],
        gaps: ['C / Assembly language depth for space telemetry'],
        dealBreakers: [],
        evidence: [
          'B.Tech IT CGPA 8.7 well exceeds the mandatory 65% / 6.84 threshold.',
          'Final year status matches official eligibility rule.',
          'Solid fundamentals in Computer Networks, Operating Systems, and Algorithms.'
        ],
        explanation: 'Fully eligible under official government criteria. Strong academic record meets cutoffs. Written technical examination covers core GATE CS/IT curriculum.',
        suggestedPrep: ['Revise GATE CS syllabus: Discrete Math, OS, Networks, DBMS', 'Practice past 5 years ISRO Scientist SC question papers']
      }
    },
    {
      id: 'job_003_postman_intern',
      title: 'Backend Engineering Intern (PPO Track)',
      company: 'Postman',
      companyNormalized: 'postman',
      location: 'Remote / Bengaluru, India',
      locationNormalized: 'remote bengaluru india',
      workArrangement: 'remote',
      employmentType: 'internship',
      isInternship: 1,
      isGovernment: 0,
      fresherEligible: 1,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'INR',
      stipend: '₹75,000 / month + Work from home setup allowance',
      description: `Postman is looking for a Backend Engineering Intern to join our core API platform team for a 6-month internship with Pre-Placement Offer (PPO) potential upon graduation.

What You’ll Do:
- Build and scale distributed backend APIs powering Postman's 30M+ developers.
- Work with Node.js, TypeScript, PostgreSQL, and AWS infrastructure.
- Optimize query performance and implement reliable message queues.

What We Look For:
- Currently enrolled in final year B.Tech/B.E in Computer Science/IT (graduating in 2025).
- Strong hands-on experience building REST APIs with Node.js or Python.
- Good understanding of databases (SQL/NoSQL) and data modeling.
- Familiarity with Docker, Git, and automated testing.`,
      applicationUrl: 'https://boards.greenhouse.io/postman/jobs/5982104',
      applicationUrlType: 'direct_ats',
      applicationUrlVerified: 1,
      postedDate: subDays(1),
      applicationDeadline: addDays(12),
      sources: [
        { type: 'google', name: 'Greenhouse ATS', url: 'https://boards.greenhouse.io/postman/jobs/5982104' },
        { type: 'jobdexo', name: 'Jobdexo', url: 'https://jobdexo.com/jobs/postman-backend-intern' }
      ],
      match: {
        score: 91,
        reqSkill: 95,
        prefSkill: 88,
        exp: 88,
        edu: 95,
        proj: 94,
        verdict: 'strong_match',
        missing: [],
        gaps: ['Kafka / RabbitMQ distributed messaging experience'],
        dealBreakers: [],
        evidence: [
          'Proven Node.js, Express, TypeScript, and PostgreSQL experience in projects and prior internship.',
          'Built microservices with Docker Compose and Redis caching.',
          'Currently in final year B.Tech IT, matching the 6-month PPO internship timeline.'
        ],
        explanation: 'Near-perfect match. Your Node.js/TypeScript backend background, API design projects, and Docker experience tick every required criterion for Postman.',
        suggestedPrep: ['Review REST API design best practices and HTTP status codes', 'Study distributed caching strategies with Redis']
      }
    },
    {
      id: 'job_004_nielit_scientist',
      title: 'Scientist ‘B’ / Technical Assistant ‘A’ (IT & Cyber Security)',
      company: 'NIELIT (National Institute of Electronics and Information Technology)',
      companyNormalized: 'nielit',
      location: 'New Delhi / Pan India',
      locationNormalized: 'new delhi pan india',
      workArrangement: 'onsite',
      employmentType: 'full-time',
      isInternship: 0,
      isGovernment: 1,
      fresherEligible: 1,
      salaryMin: 677000,
      salaryMax: 1050000,
      salaryCurrency: 'INR',
      stipend: 'Pay Level 10 (Rs. 56,100 to 1,77,500) for Scientist B',
      governmentOrg: 'Ministry of Electronics & Information Technology (MeitY)',
      notificationNumber: 'NIELIT/NDL/MeitY/2025/1',
      applicationFee: 'Rs. 800 (General/OBC), Rs. 400 (SC/ST/PwD)',
      examProcess: 'OMR based Written Examination (120 Questions: 65% Technical, 35% Generic)',
      ageCriteria: 'Upper age limit 30 years as on closing date',
      officialNotificationUrl: 'https://www.nielit.gov.in/recruitments/meity-2025-advt.pdf',
      description: `NATIONAL INSTITUTE OF ELECTRONICS AND INFORMATION TECHNOLOGY (NIELIT)
On behalf of Ministry of Electronics and Information Technology (MeitY), applications are invited for direct recruitment to the posts of Scientist 'B' (Group A) and Scientific/Technical Assistant 'A' (Group B).

Eligibility Criteria:
Bachelor degree in Technology or Engineering (B.E/B.Tech) in Computer Science, Information Technology, Cyber Security or Electronics. Final year candidates can apply.

Job Functions:
Software development, national digital portals maintenance, e-Governance infrastructure, CERT-In cybersecurity response, and government cloud deployments.`,
      applicationUrl: 'https://register-delhi.nielit.gov.in',
      applicationUrlType: 'official_gov',
      applicationUrlVerified: 1,
      postedDate: subDays(6),
      applicationDeadline: addDays(8),
      sources: [
        { type: 'government', name: 'NIELIT Official Portal', url: 'https://register-delhi.nielit.gov.in' }
      ],
      match: {
        score: 79,
        reqSkill: 82,
        prefSkill: 70,
        exp: 80,
        edu: 95,
        proj: 75,
        verdict: 'good_match',
        missing: ['Cyber security / network penetration fundamentals'],
        gaps: ['Public sector governance protocol awareness'],
        dealBreakers: [],
        evidence: [
          'Meets degree requirement (B.Tech Information Technology).',
          'Academic background includes Operating Systems and Computer Networks.'
        ],
        explanation: 'Eligible government technical vacancy. The written exam has 65% CS/IT syllabus and 35% general aptitude.',
        suggestedPrep: ['Practice NIELIT generic aptitude: quantitative, analytical reasoning', 'Review Network Security, Cryptography, and Cyber Law basics']
      }
    },
    {
      id: 'job_005_razorpay_swe',
      title: 'Associate Software Engineer (2025 Batch Off-Campus)',
      company: 'Razorpay',
      companyNormalized: 'razorpay',
      location: 'Bengaluru, India',
      locationNormalized: 'bengaluru india',
      workArrangement: 'hybrid',
      employmentType: 'full-time',
      isInternship: 0,
      isGovernment: 0,
      fresherEligible: 1,
      salaryMin: 1500000,
      salaryMax: 1900000,
      salaryCurrency: 'INR',
      stipend: null,
      description: `Razorpay is India's leading fintech infrastructure platform. We are opening our 2025 campus-independent off-campus recruitment drive for Associate Software Engineers.

Requirements:
- Graduating in 2025 with a degree in Computer Science, IT, or related technical disciplines.
- Solid understanding of Data Structures, Algorithms, and System Design basics.
- Experience with at least one backend language (Java, Go, Python, or Node.js).
- High curiosity and problem-solving drive.`,
      applicationUrl: 'https://razorpay.com/jobs/ase-2025-offcampus',
      applicationUrlType: 'company_careers',
      applicationUrlVerified: 1,
      postedDate: subDays(3),
      applicationDeadline: addDays(21),
      sources: [
        { type: 'company_career', name: 'Razorpay Careers', url: 'https://razorpay.com/jobs/ase-2025-offcampus' },
        { type: 'jobdexo', name: 'Jobdexo', url: 'https://jobdexo.com/jobs/razorpay-ase-2025' }
      ],
      match: {
        score: 86,
        reqSkill: 90,
        prefSkill: 80,
        exp: 85,
        edu: 95,
        proj: 88,
        verdict: 'strong_match',
        missing: [],
        gaps: ['Golang experience (Razorpay uses Go heavily)'],
        dealBreakers: [],
        evidence: [
          'Strong DSA foundation and 2025 batch match.',
          'Experience building full-stack microservices with database optimizations.'
        ],
        explanation: 'Strong off-campus opportunity. Focus on system design principles and concurrent programming in interviews.',
        suggestedPrep: ['Learn basic Go syntax and concurrency primitives (goroutines/channels)', 'Practice concurrency problems and transaction isolation levels']
      }
    },
    {
      id: 'job_006_senior_staff_mismatch',
      title: 'Staff Platform Architect (Distributed Cloud)',
      company: 'Stripe',
      companyNormalized: 'stripe',
      location: 'Remote, India',
      locationNormalized: 'remote india',
      workArrangement: 'remote',
      employmentType: 'full-time',
      isInternship: 0,
      isGovernment: 0,
      fresherEligible: 0,
      salaryMin: 4500000,
      salaryMax: 7000000,
      salaryCurrency: 'INR',
      stipend: null,
      description: `Stripe is hiring a Staff Platform Architect to lead global payments infrastructure.

Requirements:
- 8+ years of production experience designing multi-region distributed cloud architectures.
- Deep expertise in Kubernetes, multi-cluster service mesh, and financial regulatory compliance.
- Track record leading cross-functional engineering organizations of 20+ engineers.`,
      applicationUrl: 'https://stripe.com/jobs/staff-platform-architect',
      applicationUrlType: 'company_careers',
      applicationUrlVerified: 1,
      postedDate: subDays(7),
      applicationDeadline: addDays(30),
      sources: [
        { type: 'company_career', name: 'Stripe Careers', url: 'https://stripe.com/jobs/staff-platform-architect' }
      ],
      match: {
        score: 28,
        reqSkill: 35,
        prefSkill: 20,
        exp: 10,
        edu: 60,
        proj: 25,
        verdict: 'ineligible',
        missing: ['8+ years distributed architecture experience', 'Multi-cluster Kubernetes service mesh', 'Financial compliance engineering'],
        gaps: ['Staff-level organizational leadership'],
        dealBreakers: [
          'Mandatory requirement of 8+ years professional experience — Candidate is a final-year student (0 years full-time experience).'
        ],
        evidence: [],
        explanation: 'Definitively ineligible. This is a Staff/Principal level role requiring 8+ years of high-stakes platform ownership. Do not apply.',
        suggestedPrep: ['Focus applications on Associate, Graduate, and Fresher SWE tracks']
      }
    }
  ];

  // Insert jobs, sources, match results
  const insertJob = sqlite.prepare(`
    INSERT INTO jobs (
      id, title, company, company_normalized, location, location_normalized,
      work_arrangement, employment_type, is_internship, is_government,
      salary_min, salary_max, salary_currency, stipend, compensation_disclosed,
      description, description_hash, fresher_eligible, application_url,
      application_url_type, application_url_verified, posted_date,
      application_deadline, discovered_at, government_org, notification_number,
      application_fee, exam_process, age_criteria, official_notification_url,
      job_status, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?
    )
  `);

  const insertSource = sqlite.prepare(`
    INSERT INTO job_sources (id, job_id, source_type, source_name, source_url, original_title, discovered_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMatch = sqlite.prepare(`
    INSERT INTO match_results (
      id, job_id, resume_id, resume_version, description_hash, overall_score,
      required_skill_score, preferred_skill_score, experience_score, education_score,
      project_relevance_score, missing_mandatory, nice_to_have_gaps, deal_breakers,
      evidence, verdict, explanation, suggested_prep, full_analysis, model_used,
      tokens_used, evaluated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?
    )
  `);

  for (const j of sampleJobs) {
    const descHash = hashDesc(j.description);
    insertJob.run(
      j.id,
      j.title,
      j.company,
      j.companyNormalized,
      j.location,
      j.locationNormalized,
      j.workArrangement,
      j.employmentType,
      j.isInternship,
      j.isGovernment,
      j.salaryMin,
      j.salaryMax,
      j.salaryCurrency,
      j.stipend,
      j.salaryMin || j.stipend ? 1 : 0,
      j.description,
      descHash,
      j.fresherEligible,
      j.applicationUrl,
      j.applicationUrlType,
      j.applicationUrlVerified,
      j.postedDate,
      j.applicationDeadline,
      subDays(1),
      j.governmentOrg || null,
      j.notificationNumber || null,
      j.applicationFee || null,
      j.examProcess || null,
      j.ageCriteria || null,
      j.officialNotificationUrl || null,
      'active',
      todayStr,
      todayStr
    );

    // Sources
    for (const s of j.sources) {
      insertSource.run(
        uuidv4(),
        j.id,
        s.type,
        s.name,
        s.url,
        j.title,
        subDays(1)
      );
    }

    // Match Result
    if (j.match) {
      insertMatch.run(
        uuidv4(),
        j.id,
        resumeId,
        1,
        descHash,
        j.match.score,
        j.match.reqSkill,
        j.match.prefSkill,
        j.match.exp,
        j.match.edu,
        j.match.proj,
        JSON.stringify(j.match.missing),
        JSON.stringify(j.match.gaps),
        JSON.stringify(j.match.dealBreakers),
        JSON.stringify(j.match.evidence),
        j.match.verdict,
        j.match.explanation,
        JSON.stringify(j.match.suggestedPrep),
        'Full structured rubric evaluation',
        'claude-3-5-sonnet-20241022',
        1420,
        subDays(1)
      );
    }
  }

  // Seed sample application in tracker
  const appId1 = uuidv4();
  sqlite.prepare(`
    INSERT INTO applications (id, job_id, status, application_date, application_url_used, resume_version_used, notes, confirmation_number, next_follow_up, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    appId1,
    'job_001_cred_grad',
    'applied',
    subDays(2),
    'https://careers.cred.club/jobs/grad-swe-2025',
    1,
    'Submitted application via CRED Careers portal with customized project portfolio.',
    'CRED-APP-884192',
    addDays(7),
    subDays(2),
    todayStr
  );

  const appId2 = uuidv4();
  sqlite.prepare(`
    INSERT INTO applications (id, job_id, status, application_date, application_url_used, resume_version_used, notes, confirmation_number, next_follow_up, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    appId2,
    'job_003_postman_intern',
    'screening',
    subDays(3),
    'https://boards.greenhouse.io/postman/jobs/5982104',
    1,
    'Completed HackerRank OA on Oct 11. Passed 100% test cases for API rate-limiting problem.',
    'GH-PM-9104',
    addDays(4),
    subDays(3),
    todayStr
  );

  logger.info('Database seeded successfully with realistic opportunities and candidate profile!');
}

// Auto-run if executed directly via tsx
seedData();
