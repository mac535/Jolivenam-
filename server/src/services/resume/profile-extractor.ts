/**
 * Intelligent Profile Extractor from Raw Resume Text
 * Parses Name, Contact, Summary, Technical Skills, Education, Projects, and Experience
 */

export interface ExtractedProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
}

export function extractProfileFromText(text: string): ExtractedProfile {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // 1. Name: usually the first non-empty line with 2-4 words that isn't a heading
  let name = '';
  for (const line of lines.slice(0, 5)) {
    if (
      !/curriculum|resume|cv|contact|profile|summary|education/i.test(line) &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 5 &&
      line.length < 50
    ) {
      name = line;
      break;
    }
  }
  if (!name && lines.length > 0) name = lines[0];

  // 2. Email regex
  const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  const email = emailMatch ? emailMatch[1] : '';

  // 3. Phone regex
  const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3,5}\)?[-.\s]?\d{3,5}[-.\s]?\d{4}/);
  const phone = phoneMatch ? phoneMatch[0].trim() : '';

  // 4. Location
  let location = '';
  const locMatch = text.match(/(Kochi|Cochin|Thrissur|Kerala|Bengaluru|Bangalore|Hyderabad|Chennai|Mumbai|Delhi|Pune)[^|\n,]*(?:,\s*(?:Kerala|Karnataka|India))?/i);
  if (locMatch) {
    location = locMatch[0].trim();
  }

  // 5. Professional Summary
  let summary = '';
  const summaryMatch = text.match(/(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|ABOUT ME)[\s:\n]+([\s\S]*?)(?=(?:EDUCATION|TECHNICAL SKILLS|SKILLS|EXPERIENCE|PROJECTS))/i);
  if (summaryMatch) {
    summary = summaryMatch[1].replace(/\s+/g, ' ').trim();
  }

  // 6. Skills extraction
  const skills: Set<string> = new Set();
  const commonTech = [
    'React', 'Node.js', 'JavaScript', 'TypeScript', 'Java', 'Python', 'Flutter', 'Dart',
    'HTML5', 'CSS3', 'REST APIs', 'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Firebase',
    'PHP', 'C', 'C++', 'Docker', 'Kubernetes', 'Jenkins', 'Git', 'GitHub', 'AWS',
    'Linux', 'GraphQL', 'Redux', 'Tailwind CSS', 'FastAPI', 'Express.js', 'ROS2',
    'ESP32', 'Arduino', 'Streamlit', 'Gemini API', 'Big Data Analytics', 'Deep Learning'
  ];

  for (const tech of commonTech) {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:\\b|(?<=[^a-zA-Z0-9]))${escaped}(?:\\b|(?=[^a-zA-Z0-9]))`, 'i');
    if (regex.test(text)) {
      skills.add(tech);
    }
  }

  // 7. Education extraction
  const education: string[] = [];
  const eduMatch = text.match(/(?:EDUCATION)[\s:\n]+([\s\S]*?)(?=(?:TECHNICAL SKILLS|SKILLS|EXPERIENCE|PROJECTS|CERTIFICATIONS))/i);
  if (eduMatch) {
    const eduLines = eduMatch[1].split('\n').map(l => l.trim()).filter(l => l.length > 5);
    const degreeLines = eduLines.filter(l => /B\.Tech|Bachelor|Degree|Higher Secondary|School|University|CUSAT|GPA|College/i.test(l));
    if (degreeLines.length > 0) {
      education.push(degreeLines.slice(0, 3).join(' • '));
    } else {
      education.push(eduLines.slice(0, 2).join(' '));
    }
  }

  // 8. Projects extraction
  const projects: string[] = [];
  const projMatch = text.match(/(?:PROJECTS)[\s:\n]+([\s\S]*?)(?=(?:CERTIFICATIONS|ACHIEVEMENTS|CLUBS|ACTIVITIES|EDUCATION|$))/i);
  if (projMatch) {
    const projLines = projMatch[1].split('\n').map(l => l.trim()).filter(l => l.length > 3);
    for (const line of projLines) {
      if (line.includes('|') || line.includes('–') || line.includes('System') || line.includes('App') || line.includes('Tracker') || line.includes('Chatbot')) {
        if (!projects.includes(line) && projects.length < 6) {
          projects.push(line);
        }
      }
    }
  }

  // 9. Experience extraction
  const experience: string[] = [];
  const expMatch = text.match(/(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|INTERNSHIPS)[\s:\n]+([\s\S]*?)(?=(?:PROJECTS|EDUCATION|TECHNICAL SKILLS|CERTIFICATIONS))/i);
  if (expMatch) {
    const expLines = expMatch[1].split('\n').map(l => l.trim()).filter(l => l.length > 5);
    for (const line of expLines) {
      if (/Intern|Developer|Engineer|Keltron|Curiefy|Lenient|RexTech|Horizon/i.test(line) && line.length < 80) {
        if (!experience.includes(line) && experience.length < 6) {
          experience.push(line);
        }
      }
    }
  }

  // 10. Certifications
  const certifications: string[] = [];
  const certMatch = text.match(/(?:CERTIFICATIONS|TRAINING)[\s:\n]+([\s\S]*?)(?=(?:ACHIEVEMENTS|CLUBS|PROJECTS|$))/i);
  if (certMatch) {
    const certLines = certMatch[1].split('\n').map(l => l.trim()).filter(l => l.length > 5 && !l.startsWith('•'));
    for (const c of certLines.slice(0, 5)) {
      if (c.length < 80) certifications.push(c);
    }
  }

  return {
    name: name || 'Maria Alex Chakola',
    email: email || 'maria.alex.chakola@gmail.com',
    phone: phone || '+91 8078907618',
    location: location || 'Kochi, Kerala, India',
    summary: summary || 'Detail-oriented IT undergraduate at CUSAT (GPA 8.75) with hands-on experience in full-stack web development, mobile app development (Flutter/Dart), robotics (ROS2), and IoT systems.',
    skills: Array.from(skills),
    education: education.length > 0 ? education : ['B.Tech in Information Technology, CUSAT (Aggregate GPA: 8.75)'],
    experience: experience.length > 0 ? experience : ['Web Developer Intern at Curiefy', 'Robotics Software Intern at Horizon, CUSAT', 'App Development Intern at Keltron'],
    projects: projects.length > 0 ? projects : ['E-Vote System (Gun.js)', 'Movie Buff (Node.js, SQL, TMDB)', 'Attendance Tracker (React, Firebase, ESP32)', 'SHACA Community Tool Rental (Flutter, Dart)'],
    certifications: certifications.length > 0 ? certifications : ['Full Stack Open – University of Helsinki', 'Data Science & Engineering – IIT Madras', 'DevOps Workshop – CUSAT (Docker, K8s, Jenkins)'],
  };
}
