import type { Element } from "ziran";
import { markdownLines } from "ziran/text/markdown";
import { MarkdownLineView } from "ziran/ui/markdown";

export function CardTitle(props: { title: string }): Element {
  const lines = markdownLines("x " + props.title);
  if (lines.length === 0) {
    return <div />;
  }
  const line = lines[0];
  line.kind = "paragraph";
  if (line.spans.length > 0) {
    line.spans[0].text = line.spans[0].text.slice(2);
  }
  return <MarkdownLineView line={line} />;
}
