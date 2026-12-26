import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Auth from "./Auth.jsx";
import { HashRouter } from "react-router-dom";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-ext-400.css";
import "@fontsource/ibm-plex-mono/latin-ext-500.css";
import "@fontsource/ibm-plex-mono/latin-ext-700.css";
import "@fontsource/ibm-plex-mono/cyrillic-400.css";
import "@fontsource/ibm-plex-mono/cyrillic-500.css";
import "@fontsource/ibm-plex-mono/cyrillic-700.css";
import "./styles.css";
import "./experience.css";
import "./navigation.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/space-grotesk/latin-ext-700.css";
import "./design.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <HashRouter>
      <Auth />
    </HashRouter>
  </StrictMode>,
);
