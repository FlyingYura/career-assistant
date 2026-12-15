import { lazy, Suspense } from "react";
const Render = lazy(() => import("./Render.jsx"));
export default function Markdown({ children }) {
  return (
    <Suspense fallback={<div className="bubble">{children}</div>}>
      <Render>{children}</Render>
    </Suspense>
  );
}
