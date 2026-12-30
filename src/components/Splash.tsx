// File: src/components/Splash.tsx
// Purpose: The opening animation of the installed app. A normal browser visit never sees it, so it
// costs web visitors nothing. The style sheet ends it after 1.8 seconds, with or without JavaScript.

import LumiFace from "./LumiFace";
import SplashSound from "./SplashSound";

/** Runs before the first paint. Same checks for Android, iPhone, desktop and the Capacitor app. */
const FLAG = `try{var d=document.documentElement,s=sessionStorage;if((matchMedia("(display-mode: standalone)").matches||navigator.standalone||window.Capacitor)&&!s.getItem("ll.splash")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){s.setItem("ll.splash","1");d.setAttribute("data-splash","")}}catch(e){}`;

export default function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: FLAG }} />
      <div id="splash" aria-hidden="true"><div><LumiFace mood="hello" size={200} body /><p>LaunchLayer</p></div></div>
      <SplashSound />
    </>
  );
}
