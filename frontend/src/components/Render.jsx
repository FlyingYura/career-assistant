import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const components = {
  table: ({ node, ...props }) => (
    <div className="tablewrap">
      <table {...props} />
    </div>
  ),
  a: ({ node, ...props }) =>
    /^https?:\/\//i.test(props.href || "") ? (
      <a {...props} target="_blank" rel="noopener noreferrer" />
    ) : (
      <span>{props.children}</span>
    ),
  img: ({ alt }) => <span>{alt}</span>,
};

export default function Markdown({ children }) {
  return (
    <div className="bubble">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
