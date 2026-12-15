// ===== EASY CUSTOMISATION =====
// Change the app name, agents, quick prompts or loading lines here. No other file needs to change.
window.ARVIX = {
  name: "Arvix",
  tagline: "A council of AI agents, at your command.",
  // Agent ids must match the keys in backend/agents.py (REGISTRY)
  agents: [
    { id: "auto",      label: "Auto (Manager decides)" },
    { id: "coding",    label: "⌨ Coding" },
    { id: "reasoning", label: "∑ Reasoning" },
    { id: "research",  label: "⌕ Research" },
    { id: "vision",    label: "◉ Vision" },
    { id: "study",     label: "📚 Study (my notes)" },
    { id: "document",  label: "▤ Document" },
  ],
  quickPrompts: [
    { icon: "code",   color: "--orchid", title: "Fix my code",          text: "Explain and fix this Python error: " },
    { icon: "sigma",  color: "--peri",   title: "Solve step by step",   text: "Solve this problem step by step: " },
    { icon: "search", color: "--copper", title: "Research a topic",     text: "Research and summarise: " },
    { icon: "chart",  color: "--sakura", title: "Quiz from my notes",   text: "From my notes, make 5 exam questions on: " },
    { icon: "doc",    color: "--champ",  title: "Make a PDF",           text: "Create a PDF study note about: " },
  ],
  // The Agent Hub shows these. To add an agent card, add one entry here.
  hub: [
    { id: "manager",   name: "Manager",   icon: "agents",  color: "--orchid",   desc: "Reads your request, chooses the right agent and joins their work into one answer.", caps: ["Routing", "Planning", "Summaries"] },
    { id: "coding",    name: "Coding",    icon: "code",    color: "--peri",     desc: "Writes, explains and fixes code, step by step.", caps: ["Python", "Web", "Debugging"] },
    { id: "reasoning", name: "Reasoning", icon: "sigma",   color: "--amethyst", desc: "Solves maths and logic problems and shows the working.", caps: ["Maths", "Logic", "Steps"] },
    { id: "research",  name: "Research",  icon: "search",  color: "--copper",   desc: "Explains topics in a clear, structured way.", caps: ["Topics", "Summaries", "Outlines"] },
    { id: "vision",    name: "Vision",    icon: "image",   color: "--ocean",    desc: "Understands pictures, screenshots and diagrams you upload.", caps: ["Images", "Screens", "Diagrams"] },
    { id: "document",  name: "Document",  icon: "doc",     color: "--champ",    desc: "Writes documents and creates PDF or Word files.", caps: ["PDF", "DOCX", "Reports"] },
    { id: "study",     name: "Study",     icon: "book",    color: "--forest",   desc: "Answers only from your own notes and shows where it found it.", caps: ["Notes", "Quizzes", "Sources"] },
    { id: "image",     name: "Image",     icon: "image",   color: "--sakura",   desc: "Creates pictures from your description.", caps: ["Text to image"] },
    { id: "video",     name: "Video",     icon: "video",   color: "--ember",    desc: "Creates short videos from your description.", caps: ["Text to video"] },
  ],
  // Placeholders shown in Settings for image and video generation
  media: { imageModel: "cogview-3-flash", videoModel: "cogvideox-flash", imageSize: "1024x1024" },
  // Rotating lines shown while Arvix is working
  flavor: ["Consulting the council…", "Reading the runes…", "Sharpening the quills…", "Forging your answer…", "Gathering knowledge…"],
};
