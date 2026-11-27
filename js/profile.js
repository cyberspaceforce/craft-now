// Example profile, offered via "Load example" in the Profile panel.
// New users start with an empty profile and import their own resume.
// The profile is the ONLY source of truth the AI uses about the candidate.

export const EXAMPLE_PROFILE = `Name: Muhammad Hammad
Title: Software Engineer (Frontend: React & React Native)
Location: Pakistan
Email: hammad.node@gmail.com
Portfolio: https://hammad-node.vercel.app/
LinkedIn: https://www.linkedin.com/in/mdhamad/
GitHub: https://github.com/ChaudaryHammad

SUMMARY
Software Engineer focused on shipping high-quality software with React, React Native, and .NET. Open-source builder with a passion for clean, scalable solutions.

EXPERIENCE
- Frontend Developer, SDSol Technologies (Mar 2025 to Present)
  Build web and mobile interfaces day to day with React and React Native, shipping clean, responsive UI and working with the team to get solid product out.
  Stack: React.js, React Native, TypeScript, Tailwind CSS, JavaScript.
  Project at SDSol: Health Mesh (live SaaS product): https://gethealthmesh.site
    Built at SDSol Technologies as part of my role (a company product, NOT a personal or open-source project).
    Continuous monitoring for downtime, accessibility, SSL, and production health, so products stay up and usable for everyone. Listed on Product Hunt.
    Tags: SaaS, Uptime monitoring, Accessibility (a11y), SSL, Performance.

PERSONAL PROJECTS
- true-coord (open-source npm package): https://www.npmjs.com/package/true-coord
  Zero-config geocoding library: offline country data for 250+ countries, free OpenStreetMap geocoding, no API keys. Install: npm i true-coord
  Tags: JavaScript, Geocoding, Open Source.

SKILLS
Languages: TypeScript, JavaScript, C#, SQL
Frontend: React, React Native, Next.js, Tailwind CSS, HTML5
Backend: Node.js, Express, .NET, ASP.NET, MongoDB, SQL Server
Tools: Git, VS Code, Firebase

EDUCATION
- Bachelor of Computer Science, COMSATS University Islamabad (Sep 2020 to Jul 2024)
  Solid foundation in software development, data structures, algorithms, and database management through coursework and hands-on projects.
`;

// Shown as the placeholder of an empty profile, and used as the target format when AI tidies an import.
export const PROFILE_TEMPLATE = `Name:
Title:
Location:
Email:
Links: (portfolio, LinkedIn, GitHub)

SUMMARY
One or two lines about you.

EXPERIENCE
- Role, Company (Start to End)
  What you built or achieved. Numbers help.
  Stack: ...

PROJECTS
- Project name: link
  What it does, your role, stack.

SKILLS
Languages: ...
Frameworks: ...
Tools: ...

EDUCATION
- Degree, School (Start to End)
`;
