import { focus, signal } from "ziran";
import type { Element } from "ziran";
import { Popover } from "ziran/ui/popover";
import type { FilterValue } from "./store";

// A filter picker that stays small however many values a board has: a
// button opens a popover with a search field and at most MAX_SHOWN of the
// matching values, most used first. Typing narrows the list.

const MAX_SHOWN = 40;

export const openPicker = signal("");
const pickerSearch = signal("");

function lower(text: string): string {
  let out = "";
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    out += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : text.charAt(at);
  }
  return out;
}

function matching(values: FilterValue[], search: string): FilterValue[] {
  const wanted = lower(search);
  const shown: FilterValue[] = [];
  for (let at = 0; at < values.length && shown.length < MAX_SHOWN; at++) {
    if (wanted === "" || lower(values[at].value).includes(wanted)) {
      shown.push(values[at]);
    }
  }
  return shown;
}

function hiddenCount(values: FilterValue[], search: string, shown: number): number {
  if (search === "") {
    return values.length - shown;
  }
  const wanted = lower(search);
  let total = 0;
  for (let at = 0; at < values.length; at++) {
    if (lower(values[at].value).includes(wanted)) {
      total++;
    }
  }
  return total - shown;
}

// Long values keep their start and end: agent names often share a prefix.
function shortLabel(text: string): string {
  if (text.length <= 22) {
    return text;
  }
  return text.slice(0, 8) + "\u2026" + text.slice(text.length - 12);
}

function close(): void {
  openPicker.value = "";
  pickerSearch.value = "";
}

export function FilterPicker(props: {
  id: string;
  label: string;
  prefix: string;
  values: () => FilterValue[];
  value: () => string;
  onChange: (value: string) => void;
}): Element {
  function choose(value: string): boolean {
    props.onChange(value);
    close();
    return true;
  }
  function options(): Element[] {
    const values = props.values();
    const shown = matching(values, pickerSearch.value);
    const rows: Element[] = [];
    rows.push(
      <button className="kanban-picker-option" onClick={() => choose("")}>
        {props.label}
      </button>
    );
    for (let at = 0; at < shown.length; at++) {
      const item = shown[at];
      rows.push(
        <button
          className={
            "kanban-picker-option" +
            (item.value === props.value() ? " kanban-picker-current" : "")
          }
          title={props.prefix + item.value}
          onClick={() => choose(item.value)}
        >
          <div className="kanban-picker-text">
            {shortLabel(props.prefix + item.value)}
          </div>
          <div className="mui-caption kanban-picker-count">{String(item.count)}</div>
        </button>
      );
    }
    const more = hiddenCount(values, pickerSearch.value, shown.length);
    if (more > 0) {
      rows.push(
        <div className="mui-caption kanban-picker-more">
          {more + " more; type to search"}
        </div>
      );
    }
    return rows;
  }
  return (
    <div className="kanban-picker">
      <button
        id={props.id}
        className={
          "kanban-filter" + (props.value() !== "" ? " kanban-filter-active" : "")
        }
        onClick={() => {
          openPicker.value = openPicker.value === props.id ? "" : props.id;
          pickerSearch.value = "";
          if (openPicker.value !== "") {
            focus(props.id + "-search");
          }
          return true;
        }}
      >
        <div className="kanban-picker-text">
          {props.value() === "" ? props.label : props.prefix + props.value()}
        </div>
        <div className="kanban-picker-arrow">{"▾"}</div>
      </button>
      <Popover
        id={props.id + "-list"}
        className="kanban-picker-popover"
        anchor={props.id}
        placement="bottom-end"
        open={() => openPicker.value === props.id}
        width={260}
        onClose={() => close()}
      >
        <input
          id={props.id + "-search"}
          className="kanban-picker-search"
          placeholder="Search"
          value={pickerSearch.value}
          onInput={(value) => {
            pickerSearch.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              close();
              return true;
            }
            return false;
          }}
        />
        <div className="kanban-picker-list">
          {openPicker.value === props.id ? options() : []}
        </div>
      </Popover>
    </div>
  );
}
