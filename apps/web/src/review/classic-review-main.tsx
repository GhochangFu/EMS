import { createRoot } from "react-dom/client";

import "../index.css";
import { ClassicReview } from "./classic-review";

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(<ClassicReview />);
}
