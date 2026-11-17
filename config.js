/*
  Everything you edit lives in this file. Save it and refresh the page.

  Each project below is a showcase entry: a title, a summary and a link to
  see it, with its GitHub repository attached underneath. The repository's
  languages and last-updated date are read from GitHub; nothing here needs
  a password or a token.
*/
window.PORTFOLIO = {
  // 1. Your GitHub username (the part after github.com/). Leave "" to see sample data.
  githubUsername: "nshuai808",

  // 2. Who you are. Leave name or tagline as "" to use what your GitHub profile says.
  name: "Nathanael Shuai",
  tagline: "I'm currently studying CS and Business Administration at the University of Michigan and I build things and love to share what I've done. I have interests in many fields I want to build in so my projects will range! Feel free to check it out!",

  // 3. The closing section at the bottom of the page.
  about:
    "Thanks for visiting! I'm interested in pursing SWE, Product management, Start ups, or anything adjacent! Always open to feedback!",

  // Links shown under your name. Label on the left, address on the right.
  // Your GitHub profile is added automatically.
  links: {
    // "Email": "nshuai@umich.edu",
    // "LinkedIn": "https://www.linkedin.com/in/nathanael-shuai",
  },

  // 4. Your projects, in the order they appear. Only these are shown.
  //
  //   title     name shown on the page
  //   summary   what it is and what it does, in a sentence or two
  //   link      where people can see it: a live site, a demo video, slides.
  //             This becomes the main button. Leave "" if there is nothing to visit.
  //   repo      the repository to attach: "owner/name", just "name" for one of
  //             your own, or a pasted GitHub link. Leave out if there is none.
  //   image     optional screenshot, e.g. "images/urge.png"
  //   tags      optional short labels, e.g. ["React", "Hackathon"]
  //
  // To add a project, copy one { ... } block and change it. Private repositories
  // cannot be attached, because the page reads GitHub without signing in.
  projects: [
    {
      title: "URGE Project 2",
      summary: "Deal Review is a tool that helps a loan reviewer decide what to look at first. Drop in an applicant's Excel workbook and it runs data checks, compares the numbers to your own benchmarks, stress-tests scenarios and flags development, completed-project and sponsor risks. Each flag explains the evidence and suggests a question to ask. Files are read in the browser and never uploaded, and an optional AI second opinion only connects the findings. All sample data is made up.",
      link: "https://urge-project-2-1.onrender.com/",
      repo: "Ross-Business-Tech/Urge-Project-2",
      image: "https://urge-project-2-1.onrender.com/project-preview.png",
      tags: ["Render", "React", "Vite", "Node.js", "GitHub", "AI Implementation"],
    },
  ],

  // Also list the rest of your own repositories as small one-line entries
  // under the projects?
  showOthers: false,

  // 5. Only used if the projects list above is empty: the page then shows your
  // most recently pushed repositories on its own.
  maxBranches: 6,
  hide: [],             // repositories to leave out, e.g. ["old-homework"]
  includeForks: false,  // include repositories you forked from someone else?

  // 6. The dashed "what's next" branch at the top. Set to "" to remove it.
  nextUp: "The next project starts here.",

  // 7. List recent commits under each attached repository? 0 = no, 4 = the last four.
  commitsPerProject: 0,
};
