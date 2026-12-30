// How good are the answers? Real ways people ask, including typos, Hindi and Hinglish, each with the
// job (or tool) that must come first. This is the "AI quality" test: search costs nothing per use, so
// it has to be right by design. Add every query that ever went wrong for a real person.
import { describe, expect, it } from "vitest";
import { matchTasks, searchTools } from "@/lib/directory";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";

const JOBS: Record<string, string[]> = {
  "make-presentations": ["make a presentation", "ppt maker", "pitch deck for investors", "slides from a word document", "powerpoint", "presentaton maker", "ppt banana hai", "प्रेजेंटेशन बनाना है"],
  "summarize-documents": ["summarise a pdf", "summary of long report", "read this contract and explain", "tldr of a book", "pdf summarizer", "sumarize pdf", "chat with my documents", "सारांश"],
  "write-content": ["write a blog post", "help me write emails", "cover letter", "linkedin post", "resume writer", "product descriptions for my shop", "email likhna hai", "write an essay"],
  "edit-and-proofread": ["fix my grammar", "proofread my essay", "make this paragraph sound better", "paraphrasing tool", "grammer check", "check spelling"],
  "research-with-sources": ["research with citations", "find academic papers", "literature review", "fact check something", "answers with sources", "scientific papers"],
  "analyze-data": ["analyse excel sheet", "excel formulas", "make charts from csv", "sales data analysis", "google sheets help", "spredsheet"],
  "generate-images": ["create images from text", "ai art", "draw a picture", "image generator", "photo banana", "make illustrations", "तस्वीर बनाओ"],
  "design-graphics": ["instagram post design", "poster for diwali", "youtube thumbnail", "birthday invitation", "flyer", "social media graphics", "infographic"],
  "edit-photos": ["remove background from photo", "enhance old photo", "photo editor", "passport size photo", "remove object from picture", "blur background", "unblur image"],
  "design-logos": ["logo for my cafe", "brand logo", "logo maker free", "लोगो"],
  "design-ui": ["design an app screen", "website mockup", "figma alternative for ui", "wireframe"],
  "create-videos": ["text to video", "make a video from photos", "ai avatar video", "explainer video", "video banana hai"],
  "edit-videos-and-podcasts": ["edit reels", "cut silence from podcast", "add captions to video", "video editor", "shorts from long video"],
  "transcribe-audio": ["transcribe an interview", "voice to text", "audio to text", "subtitles for my film", "speech to text hindi", "convert recording to text"],
  "text-to-speech": ["voice over in hindi", "read text aloud", "clone my voice", "voiceover for youtube", "text to voice", "narration"],
  "translate-and-dub": ["translate english to hindi", "dub a video", "translate document", "anuvad"],
  "make-music": ["make a song", "background music", "gaana banana hai", "music for my video", "beat maker"],
  "write-code": ["help me code in python", "debug my code", "fix this bug", "coding assistant", "javascript", "sql query"],
  "build-apps-without-code": ["build an app without coding", "make a website", "no code app builder", "website banana hai", "landing page builder", "create a mobile app"],
  "take-meeting-notes": ["meeting notes", "record zoom calls", "minutes of meeting", "google meet summary"],
  "automate-workflows": ["automate my work", "connect gmail to sheets", "zapier alternative", "ai agent for tasks", "workflow automation"],
  "customer-support": ["chatbot for my website", "customer support bot", "whatsapp bot for business", "answer customer questions"],
  "marketing-and-seo": ["seo tool", "keyword research", "facebook ads", "marketing plan", "rank on google"],
  "learn-and-study": ["study for upsc", "homework help", "flashcards", "solve maths problem", "neet preparation", "padhai", "learn english"],
  "run-ai-locally": ["run ai offline", "private ai on my laptop", "local llm", "open source model on pc"],
};
const NAMED: Array<[string, string]> = [["chatgpt", "chatgpt"], ["chat gpt", "chatgpt"], ["claude ai", "claude"], ["midjourny", "midjourney"], ["eleven labs", "elevenlabs"], ["perplexity", "perplexity"], ["canva alternatives", "canva"], ["notebook lm", "notebooklm"], ["gama app", "gamma"], ["curser", "cursor"]];

/** Written after the rules, to see how they do on wording nobody prepared for. Do not tune against these. */
const UNSEEN: Array<[string, string]> = [
  ["i have an interview recording and want it typed out", "transcribe-audio"], ["turn my notes into slides", "make-presentations"], ["shorten a 40 page document", "summarize-documents"], ["write captions for instagram", "write-content"],
  ["check my english before i send this mail", "edit-and-proofread"], ["where can i find studies about sleep", "research-with-sources"], ["understand my monthly expenses in excel", "analyze-data"], ["picture of a cat in space", "generate-images"],
  ["wedding card design", "design-graphics"], ["make my old family photo clear", "edit-photos"], ["logo for youtube channel", "design-logos"], ["ui for a food delivery app", "design-ui"],
  ["turn my script into a video", "create-videos"], ["remove umm from my podcast", "edit-videos-and-podcasts"], ["ai that speaks in my voice", "text-to-speech"], ["convert this letter to marathi", "translate-and-dub"],
  ["rap song about my friend", "make-music"], ["why is my python script not working", "write-code"], ["i want to launch an app but cannot code", "build-apps-without-code"], ["who said what in my team meeting", "take-meeting-notes"],
  ["send a whatsapp message automatically when someone fills a form", "automate-workflows"], ["reply to customers at night", "customer-support"], ["get more visitors to my website", "marketing-and-seo"], ["prepare for ssc exam", "learn-and-study"],
  ["ai without internet", "run-ai-locally"], ["resume for a fresher", "write-content"], ["poster for a cricket tournament", "design-graphics"], ["make a cartoon of me", "generate-images"], ["summarise youtube video", "summarize-documents"], ["photo se background hatana hai", "edit-photos"],
  ["hindi mein voice over", "text-to-speech"], ["website banwani hai", "build-apps-without-code"], ["mujhe ppt chahiye", "make-presentations"], ["gaane ke lyrics", "make-music"], ["bijli bill ka data excel mein", "analyze-data"], ["vedio editing", "edit-videos-and-podcasts"],
  ["transcripton of lecture", "transcribe-audio"], ["automatic replys for my shop", "customer-support"], ["presentasion for school project", "make-presentations"], ["essay on climate change", "write-content"],
];

describe("search quality", () => {
  const miss: string[] = [];
  let all = 0;
  for (const [job, qs] of Object.entries(JOBS)) for (const q of qs) {
    all++;
    const first = matchTasks(q)[0]?.slug ?? "nothing";
    const top = searchTools(EDITORIAL_TOOLS, q).slice(0, 3);
    if (first !== job || !top.some((t) => t.tasks.includes(job))) miss.push(`${q} → ${first} [${top.map((t) => t.slug)}], wanted ${job}`);
  }
  for (const [q, slug] of NAMED) { all++; const got = searchTools(EDITORIAL_TOOLS, q)[0]?.slug ?? "nothing"; if (got !== slug) miss.push(`${q} → ${got}, wanted ${slug}`); }
  it("puts the right job first at least 97 times in 100", () => {
    const score = 1 - miss.length / all;
    console.log(`search quality: ${all - miss.length} of ${all} (${(score * 100).toFixed(1)}%)${miss.length ? `\n  ${miss.join("\n  ")}` : ""}`);
    expect(score).toBeGreaterThanOrEqual(0.97);
  });
  it("copes with wording it was not prepared for", () => {
    const bad = UNSEEN.filter(([q, job]) => matchTasks(q)[0]?.slug !== job);
    const near = UNSEEN.filter(([q, job]) => !matchTasks(q).slice(0, 3).some((t) => t.slug === job));
    console.log(`unseen wording: first ${UNSEEN.length - bad.length} of ${UNSEEN.length}, in the first three ${UNSEEN.length - near.length}\n  ${bad.map(([q, j]) => `${q} → ${matchTasks(q)[0]?.slug ?? "nothing"}, wanted ${j}`).join("\n  ")}`);
    expect(1 - bad.length / UNSEEN.length).toBeGreaterThanOrEqual(0.7);
  });
  it("answers in under 5 ms and survives nonsense", () => {
    const t = performance.now();
    for (const q of ["", " ", "🙂🙂", "a".repeat(5000), "<script>alert(1)</script>", "'; drop table", "….", "the of and", "null", "constructor", "__proto__", "toString"]) expect(Array.isArray(searchTools(EDITORIAL_TOOLS, q))).toBe(true);
    for (let i = 0; i < 200; i++) searchTools(EDITORIAL_TOOLS, "make a presentation for my class");
    expect((performance.now() - t) / 212).toBeLessThan(5);
  });
});
