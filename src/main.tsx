import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
// Mapbox CSS is required for proper marker and control styling
import "mapbox-gl/dist/mapbox-gl.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
