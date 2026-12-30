// File: src/app/legal/privacy/page.tsx
// Purpose: Privacy Policy — DPDP Act 2023 + GDPR aligned, with the third-party advertising
// disclosures Google AdSense requires. Review with qualified counsel before launch.

import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What LaunchLayer collects, why, how ads and analytics cookies work, and your rights under India's DPDP Act and the GDPR.",
  alternates: { canonical: "/legal/privacy" },
};

const GRIEVANCE = process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER || "Kartikeya Mishra";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p>We collect the minimum we need to run LaunchLayer. We do not sell your personal data.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account data:</strong> name, email and sign-in provider when you create an account.</li>
        <li><strong>Content you create:</strong> reviews, requests, comments, tool submissions and the tools you save. Saved tools and their notes are private to you; reviews, requests and comments are public under your display name.</li>
        <li><strong>Usage events:</strong> how often each action happens in a day (for example “saved a tool”), as a total for everyone. No account, address or text is attached.</li>
        <li><strong>Searches on the tools page:</strong> we count how often each phrase is searched, to learn what to add and write about. We store the phrase and a total, never who searched or their IP address. Phrases that look like contact details are not stored, staff see only phrases searched three or more times, and entries are deleted 180 days after the last search.</li>
        <li><strong>Questions you send from the Ask page:</strong> the text only, with no account or contact details attached. Editors read them to decide what to research.</li>
        <li><strong>Product claims:</strong> if you claim a listing, we store your account ID, the product, a verification code and any corrections you propose. Withdrawing the claim deletes them.</li>
        <li><strong>Payments:</strong> if you buy something, we store the order, amount, dates, receipt number, your email and the payment company&apos;s reference. We never receive your full card or bank details.</li>
        <li><strong>Support requests:</strong> what you write to us, your name and email, and our replies.</li>
        <li><strong>Visits while signed in:</strong> the days on which you used the site, to understand whether people come back. Not which pages you read.</li>
        <li><strong>What you need:</strong> when you say you need something, we keep that with your account so you count once and can be told when it is solved. If you came through someone&apos;s link we keep the link&apos;s random code. They see how many people came, never who. Before you join, your taps stay on your device.</li>
        <li><strong>Daily limits:</strong> how many posts, votes and similar your account made today, to stop spam. Replaced each day.</li>
        <li><strong>Listing counts:</strong> how many times a listing was viewed and its site opened. Totals only. To avoid double counting the IP address stays in server memory for a short time and is never saved.</li>
        <li><strong>Your AI stack:</strong> the tools, prices and renewal dates you type in the check-up stay on your device. They reach your account only if you have Plus and choose to save them. A shared stack link holds tool names, never prices.</li>
        <li><strong>Community:</strong> stacks you publish show your display name, role and city. Your city Circle, your “did it work?” answers and your digest topics are private. Only totals are shown.</li>
        <li><strong>On your device only:</strong> tools saved before you sign in, the tools you opened from here (so we can ask once whether they worked), your character and progress in Lumi&apos;s town, and your sound setting.</li>
        <li><strong>Your interests</strong> for daily picks stay on your device and are never sent to your account.</li>
        <li><strong>Technical data:</strong> standard server logs (IP address, browser type) kept for security and abuse prevention.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To operate the directory and demand board, prevent spam and abuse, keep listings accurate, understand which features help people, and show ads that fund the free service.</p>
      <h2>Cookies, analytics and advertising</h2>
      <ul>
        <li>We ask for your choice before loading Google Analytics or ads. Essential features work either way.</li>
        <li>
          We use <strong>Google AdSense</strong> to show ads. Third-party vendors, including Google, use cookies to serve ads based on your
          prior visits to this and other websites. Google&apos;s use of advertising cookies enables it and its partners to serve ads
          based on your visits to our site and/or other sites on the internet.
        </li>
        <li>
          You can opt out of personalised advertising in <a href="https://adssettings.google.com" target="_blank" rel="noopener">Google Ads Settings</a>,
          and learn more at <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener">how Google uses information from sites that use its services</a>.
          You can also opt out of some third-party vendors&apos; personalised ads at <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener">aboutads.info</a>.
        </li>
        <li>If you choose “Decline”, analytics stay off and we request non-personalised ads only. You can change your choice any time via “Cookie preferences” in the footer.</li>
      </ul>
      <h2>Lumi assistant and Telegram bot</h2>
      <ul>
        <li>Questions you type to Lumi are sent to our search to find matching tools. We don&apos;t store the text of your questions; we record only that a search happened and its length.</li>
        <li>If you use the microphone, your browser&apos;s own speech service (for example Google in Chrome, or Apple in Safari) turns speech into text under that provider&apos;s privacy terms. We receive only the resulting text.</li>
        <li>If you message our Telegram bot, Telegram delivers your message to us so we can reply. We use it only to answer and don&apos;t store it. Telegram&apos;s own privacy policy applies to your use of Telegram.</li>
      </ul>
      <h2>Drafts on your device</h2>
      <p>Unfinished requests and submissions are autosaved in your browser&apos;s local storage on that device only, so you can finish later. They are deleted after 30 days, when you submit, or when you choose “Start over”.</p>
      <h2>Who processes data for us</h2>
      <p>Google Firebase (authentication and database), our hosting provider (Google Cloud, or Vercel), Google Analytics and Google AdSense. If you pay us, Razorpay (India) or PayPal (elsewhere) handles the payment under its own privacy terms. If you turn on the weekly digest, Resend delivers it to your email address. When you open a link that another member posted, we may send that web address, without your identity, to Google Web Risk to check whether it is known to be dangerous.</p>
      <p>Our editors may use an AI provider (such as Anthropic, OpenAI or Google) to help outline or draft articles. We send editorial notes and reader questions, not your account data.</p>
      <h2>Your rights</h2>
      <p>
        Under India&apos;s Digital Personal Data Protection Act 2023 and, where applicable, the GDPR, you can access, correct, export
        and delete your data, and withdraw consent. Deletion is self-serve on your <Link href="/account">Account</Link> page or by
        email; we complete requests within 30 days, subject to legal retention obligations.
      </p>
      <h2>Retention</h2>
      <p>Account data is kept while your account exists. Usage totals are kept for up to 25 months. Moderation records are kept as required by law. Payment and tax records are kept for the period the law requires, even if you delete your account.</p>
      <h2>Children</h2>
      <p>LaunchLayer is not directed at children. Accounts are for people aged 18 and over.</p>
      <h2>Grievance Officer and contact</h2>
      <p>
        {GRIEVANCE} — <a href={`mailto:${CONTACT_EMAIL}?subject=Privacy%20grievance`}>{CONTACT_EMAIL}</a>. We acknowledge grievances within
        24 hours and aim to resolve them within 15 days.
      </p>
      <h2>Changes</h2>
      <p>We will post changes here and update the date above. Material changes will be announced on the site before they take effect.</p>
    </LegalPage>
  );
}
