import { useLayoutEffect, useRef, useState } from "react";
import { Schema, type Node as PMNode, type Mark } from "prosemirror-model";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  baseKeymap,
  chainCommands,
  splitBlockAs,
  setBlockType,
} from "prosemirror-commands";
import { history, undo, redo, undoDepth, redoDepth } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Undo2,
  Redo2,
  RemoveFormatting,
  List,
} from "lucide-react";
import { useText } from "./i18n";
import type { ResumeRow, Run, Template } from "./model";
import "prosemirror-view/style/prosemirror.css";
import "./richResume.css";

const fonts = [
  "Arial",
  "Calibri",
  "Cambria",
  "Georgia",
  "Times New Roman",
  "Verdana",
  "Courier New",
  "Tahoma",
];
const kinds = {
  body: "Paragraph",
  name: "Name",
  section: "Section",
  project: "Subheading",
  bullet: "Bullet",
  contact: "Contact",
  link: "Link",
  salutation: "Salutation",
};
type Format = keyof Omit<Run, "text">;
const mark = (css: (v: string | number | boolean) => string) => ({
  attrs: { value: {} },
  toDOM: (m: Mark) => ["span", { style: css(m.attrs.value) }, 0] as const,
});
const schema = new Schema({
  nodes: {
    doc: { content: "line+" },
    line: {
      content: "text*",
      attrs: { kind: { default: "body" }, align: { default: null } },
      toDOM: (node) => [
        "div",
        {
          class: node.attrs.kind,
          style: node.attrs.align ? "text-align:" + node.attrs.align : "",
        },
        0,
      ],
    },
    text: {},
  },
  marks: {
    font: mark((v) => "font-family:" + v),
    size: mark((v) => "font-size:" + v + "pt"),
    color: mark((v) => "color:" + v),
    bold: mark((v) => "font-weight:" + (v ? "bold" : "normal")),
    italic: mark(() => "font-style:italic"),
    underline: mark(() => "text-decoration:underline"),
  },
});
function documentFrom(rows: ResumeRow[]) {
  return schema.node(
    "doc",
    null,
    rows.length
      ? rows.map(({ kind, align, runs }) =>
          schema.node(
            "line",
            { kind, align: align ?? null },
            runs.map(({ text, ...style }) =>
              schema.text(
                text,
                Object.entries(style).map(([key, value]) =>
                  schema.mark(key, { value }),
                ),
              ),
            ),
          ),
        )
      : [schema.node("line", { kind: "name" })],
  );
}
function read(doc: PMNode) {
  const rows: ResumeRow[] = [];
  doc.forEach((line) => {
    const runs: Run[] = [];
    line.forEach((node) =>
      runs.push({
        text: node.text!,
        ...Object.fromEntries(
          node.marks.map((m) => [m.type.name, m.attrs.value]),
        ),
      }),
    );
    rows.push({
      kind: line.attrs.kind,
      ...(line.attrs.align ? { align: line.attrs.align } : {}),
      runs,
    });
  });
  return rows;
}
function current(state: EditorState, key: Format) {
  const { $from, empty } = state.selection;
  const mark = schema.marks[key].isInSet(
    empty
      ? (state.storedMarks ?? $from.marks())
      : ($from.nodeAfter?.marks ?? $from.marks()),
  );
  return mark
    ? mark.attrs.value
    : key === "bold"
      ? ["name", "section", "project", "salutation"].includes(
          $from.parent.attrs.kind,
        )
      : undefined;
}
function format(key: Format, value?: string | number | boolean): Command {
  return (state, dispatch) => {
    const { from, to, empty } = state.selection;
    const type = schema.marks[key];
    const tr = state.tr;
    if (value === undefined)
      empty ? tr.removeStoredMark(type) : tr.removeMark(from, to, type);
    else {
      const style = type.create({ value });
      empty ? tr.addStoredMark(style) : tr.addMark(from, to, style);
    }
    dispatch?.(tr);
    return true;
  };
}
function toggle(key: "italic" | "underline" | "bold"): Command {
  return (state, dispatch) =>
    format(
      key,
      current(state, key) ? (key === "bold" ? false : undefined) : true,
    )(state, dispatch);
}
function paragraph(attrs: Partial<Pick<ResumeRow, "kind" | "align">>): Command {
  return (state, dispatch) => {
    const { from, to } = state.selection;
    const tr = state.tr;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.isTextblock)
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
    });
    dispatch?.(tr);
    return true;
  };
}
const enter = chainCommands(
  (s, d) =>
    s.selection.$from.parent.attrs.kind === "bullet" &&
    !s.selection.$from.parent.content.size
      ? setBlockType(schema.nodes.line, { kind: "body" })(s, d)
      : false,
  splitBlockAs((node, atEnd) => ({
    type: schema.nodes.line,
    attrs: {
      ...node.attrs,
      kind: atEnd && node.attrs.kind !== "bullet" ? "body" : node.attrs.kind,
    },
  })),
);
const plugins = [
  history(),
  keymap({
    "Mod-z": undo,
    "Mod-y": redo,
    "Shift-Mod-z": redo,
    "Mod-b": toggle("bold"),
    "Mod-i": toggle("italic"),
    "Mod-u": toggle("underline"),
    Enter: enter,
    "Shift-Enter": enter,
    Backspace: (s, d) =>
      s.selection.empty &&
      s.selection.$from.parentOffset === 0 &&
      s.selection.$from.parent.attrs.kind === "bullet"
        ? paragraph({ kind: "body" })(s, d)
        : false,
  }),
  keymap(baseKeymap),
];
const create = (rows: ResumeRow[]) =>
  EditorState.create({ doc: documentFrom(rows), plugins });

function syncSelection(v: EditorView) {
  const selection = v.dom.ownerDocument.getSelection();
  if (
    !selection?.anchorNode ||
    !selection.focusNode ||
    !v.dom.contains(selection.anchorNode) ||
    !v.dom.contains(selection.focusNode)
  )
    return false;
  const anchor = v.posAtDOM(selection.anchorNode, selection.anchorOffset);
  const head = v.posAtDOM(selection.focusNode, selection.focusOffset);
  const next = TextSelection.between(
    v.state.doc.resolve(anchor),
    v.state.doc.resolve(head),
  );
  if (!next.eq(v.state.selection)) v.dispatch(v.state.tr.setSelection(next));
  return false;
}
export default function RichResume({
  rows,
  template,
  edit,
}: {
  rows: ResumeRow[];
  template: Template;
  edit: (rows: ResumeRow[]) => void;
}) {
  const t = useText();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const last = useRef(rows);
  const update = useRef(edit);
  update.current = edit;
  const [, redraw] = useState(0);
  const attrs = {
    class: "paper cv " + template,
    role: "textbox",
    "aria-label": t("Edit résumé"),
    "aria-multiline": "true",
    spellcheck: "true",
    "data-placeholder": t("Start typing your résumé…"),
  };
  useLayoutEffect(() => {
    const editor = new EditorView(host.current!, {
      state: create(rows),
      attributes: attrs,
      dispatchTransaction(tr) {
        const next = editor.state.apply(tr);
        editor.updateState(next);
        if (tr.docChanged) {
          last.current = read(next.doc);
          update.current(last.current);
        }
        redraw((i) => i + 1);
      },
      // A native select can take focus before the final selectionchange fires.
      handleDOMEvents: {
        blur: syncSelection,
      },
      // Paste external content as text, without importing HTML or remote assets.
      handlePaste(v, event) {
        const raw = event.clipboardData?.getData("text/plain");
        if (!raw) return true;
        const lines = raw.replace(/\r\n?/g, "\n").split("\n");
        const tr = v.state.tr.insertText(lines[0]);
        for (const line of lines.slice(1)) {
          tr.split(tr.selection.from, 1, [
            { type: schema.nodes.line, attrs: { kind: "body" } },
          ]);
          if (line) tr.insertText(line);
        }
        v.dispatch(tr.scrollIntoView());
        return true;
      },
      handleDrop(_v, _event, _slice, moved) {
        return !moved;
      },
    });
    view.current = editor;
    redraw((i) => i + 1);
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const editor = view.current!;
    editor.setProps({ attributes: attrs });
    if (rows !== last.current) {
      last.current = rows;
      const next = create(rows);
      if (!next.doc.eq(editor.state.doc)) {
        editor.updateState(next);
        redraw((i) => i + 1);
      }
    }
  }, [rows, template, attrs["aria-label"]]);
  const state = view.current?.state;
  const kind =
    (state?.selection.$from.parent.attrs.kind as ResumeRow["kind"]) || "body";
  const align =
    state?.selection.$from.parent.attrs.align ??
    (template === "Classic" && ["name", "contact", "link"].includes(kind)
      ? "center"
      : "left");
  function run(command: Command) {
    const v = view.current;
    if (!v) return;
    if (v.hasFocus()) syncSelection(v);
    command(v.state, v.dispatch, v);
    v.focus();
  }
  const active = (key: Format) => state && current(state, key);
  function button(
    title: string,
    Icon: typeof Bold,
    command: Command,
    pressed?: boolean,
    disabled = false,
  ) {
    return (
      <button
        key={title}
        type="button"
        aria-label={t(title)}
        title={t(title)}
        aria-pressed={pressed}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => run(command)}
      >
        <Icon size={17} />
      </button>
    );
  }
  return (
    <div className="rich-resume">
      <div
        className="format-bar"
        role="group"
        aria-label={t("Text formatting")}
      >
        <div>
          {button("Undo", Undo2, undo, undefined, !state || !undoDepth(state))}
          {button("Redo", Redo2, redo, undefined, !state || !redoDepth(state))}
        </div>
        <select
          aria-label={t("Paragraph style")}
          value={kind}
          onChange={(e) =>
            run(paragraph({ kind: e.target.value as ResumeRow["kind"] }))
          }
        >
          {Object.entries(kinds).map(([k, label]) => (
            <option key={k} value={k}>
              {t(label)}
            </option>
          ))}
        </select>
        <select
          aria-label={t("Font family")}
          value={active("font") ?? ""}
          onChange={(e) => run(format("font", e.target.value || undefined))}
        >
          <option value="">{t("Font")}</option>
          {fonts.map((font) => (
            <option key={font} style={{ fontFamily: font }}>
              {font}
            </option>
          ))}
        </select>
        <select
          aria-label={t("Font size")}
          value={active("size") ?? ""}
          onChange={(e) =>
            run(format("size", Number(e.target.value) || undefined))
          }
        >
          <option value="">{t("Auto")}</option>
          {Array.from({ length: 65 }, (_, i) => (
            <option key={i} value={i + 8}>
              {i + 8} pt
            </option>
          ))}
        </select>
        <div>
          {button("Bold", Bold, toggle("bold"), !!active("bold"))}
          {button("Italic", Italic, toggle("italic"), !!active("italic"))}
          {button(
            "Underline",
            Underline,
            toggle("underline"),
            !!active("underline"),
          )}
          <label
            className="ink"
            style={
              { "--ink": active("color") ?? "#182d3a" } as React.CSSProperties
            }
            title={t("Text color")}
          >
            A
            <input
              type="color"
              aria-label={t("Text color")}
              value={active("color") ?? "#182d3a"}
              onChange={(e) => run(format("color", e.target.value))}
            />
          </label>
          {button("Clear formatting", RemoveFormatting, (s, d) => {
            const { from, to, empty } = s.selection;
            d?.(empty ? s.tr.setStoredMarks([]) : s.tr.removeMark(from, to));
            return true;
          })}
        </div>
        <div>
          {button(
            "Align left",
            AlignLeft,
            paragraph({ align: "left" }),
            align === "left",
          )}
          {button(
            "Center",
            AlignCenter,
            paragraph({ align: "center" }),
            align === "center",
          )}
          {button(
            "Align right",
            AlignRight,
            paragraph({ align: "right" }),
            align === "right",
          )}
          {button(
            "Justify",
            AlignJustify,
            paragraph({ align: "justify" }),
            align === "justify",
          )}
          {button(
            "Bullet list",
            List,
            paragraph({ kind: kind === "bullet" ? "body" : "bullet" }),
            kind === "bullet",
          )}
        </div>
      </div>
      <div className="sheet-host" ref={host} />
    </div>
  );
}
