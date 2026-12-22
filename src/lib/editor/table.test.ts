import { describe, expect, it } from "vitest";
import { after } from "@/test/marked";
import type { Edit, EditorState } from "./commands";
import { addColumn, alignColumn, columnsOf, moveColumn, moveRow, removeColumn, removeRow, stepCell, stepRow, tableAt, tidyTable } from "./table";

const source = "Text\n\n| a | bb |\n|---|:-:|\n| one | two |\n| three | 4 \\| 5 |\n\nafter";
/** Puts the caret in front of `at`, runs the command and returns the lines of the table. */
function at(where: string, command: (state: EditorState) => Edit | null, value = source): string[] | null {
  const caret = value.indexOf(where);
  const state = { value, start: caret, end: caret };
  return after(state, command(state))?.split("\n").filter((line) => line.includes("|")) ?? null;
}

describe("moving through a table", () => {
  it("goes to the next cell and lines the columns up", () => {
    expect(at("one", stepCell(false))).toEqual(["| a     |   bb   |", "| ----- | :----: |", "| one   |  ⟨two⟩   |", "| three | 4 \\| 5 |"]);
  });

  it("adds a row behind the last cell", () => {
    expect(at("4 ", stepCell(false))?.at(-1)).toBe("| ⟨⟩      |        |");
  });

  it("goes back, and stays in the first cell", () => {
    expect(at("two", stepCell(true))?.[2]).toBe("| ⟨one⟩   |  two   |");
    expect(at("a |", stepCell(true))?.[0]).toBe("| ⟨a⟩     |   bb   |");
  });

  it("leaves the table with Enter on an empty last row", () => {
    const value = "| a | b |\n| - | - |\n|  |  |";
    const caret = value.lastIndexOf("|  |  |") + 2;
    const state = { value, start: caret, end: caret };
    expect(after(state, stepRow(state))).toBe("| a   | b   |\n| --- | --- |\n\n⟨⟩");
  });
});

describe("changing a table", () => {
  it("adds, removes and moves rows and columns", () => {
    expect(at("one", removeRow)).toHaveLength(3);
    expect(at("a |", removeRow)).toBeNull();
    expect(at("one", addColumn)?.[2]).toBe("| one   | ⟨⟩    |  two   |");
    expect(at("two", removeColumn)).toEqual(["| a     |", "| ----- |", "| ⟨one⟩   |", "| three |"]);
    expect(at("three", moveRow(true))?.[2]).toBe("| ⟨three⟩ | 4 \\| 5 |");
    expect(at("bb", moveColumn(true))?.[0]).toBe("|   ⟨bb⟩   | a     |");
  });

  it("writes the alignment into the divider", () => {
    expect(at("two", alignColumn("right"))?.[1]).toBe("| ----- | -----: |");
  });

  it("works inside a quote", () => {
    expect(at("1", stepCell(false), "> x | y\n> --- | ---\n> 1 | 2")).toEqual(["> | x   | y   |", "> | --- | --- |", "> | 1   | ⟨2⟩   |"]);
  });

  it("counts Chinese and Japanese signs as two", () => {
    expect(columnsOf("名前")).toBe(4);
    expect(columnsOf("é")).toBe(1);
  });
});

describe("what is not a table", () => {
  it("is left alone", () => {
    expect(at("1", stepCell(false), "```\n| a | b |\n| - | - |\n| 1 | 2 |\n```")).toBeNull();
    expect(at("c", tidyTable, "a | b\nc | d")).toBeNull();
    expect(tableAt("plain text", 3)).toBeNull();
    expect(tableAt("", 0)).toBeNull();
    expect(tableAt("\n| a | b |\n| - | - |", 0)).toBeNull();
    expect(tableAt("\n| a | b |\n| - | - |", 1)).toMatchObject({ row: 0, column: 0 });
  });
});
