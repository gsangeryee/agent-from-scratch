// EP03 — the four tools. Split out of index.ts so the loop stays readable.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";

// One unclipped bash output can blow the whole context window. This is the cheapest fix.
const MAX_OUTPUT = 5000;

function clip(text: string): string {
  return text.length <= MAX_OUTPUT ? text : text.slice(0, MAX_OUTPUT) + "\n… [truncated]";
}

// zod earns its place by doing exactly one thing: one definition, two outputs —
// the TypeScript type and the JSON Schema the API needs. They can never drift apart.
const schemas = {
  read_file: z.object({
    path: z.string().describe("Path to the file, relative to the current directory."),
  }),
  write_file: z.object({
    path: z.string().describe("Path to write. Overwrites the whole file if it exists."),
    content: z.string().describe("The complete new contents of the file."),
  }),
  edit_file: z.object({
    path: z.string().describe("Path to the file to edit."),
    old: z.string().describe("Exact text to replace. Must appear EXACTLY ONCE in the file."),
    new: z.string().describe("Text to put in its place."),
  }),
  bash: z.object({
    command: z.string().describe("Shell command to run. Non-interactive only: no vim, top, or anything that waits for input."),
  }),
};

const descriptions: Record<keyof typeof schemas, string> = {
  read_file: "Read a text file. Returns the contents with line numbers, so you can quote exact text back to edit_file.",
  write_file: "Create a file, or replace one entirely. To change part of an existing file prefer edit_file.",
  edit_file: "Replace one exact snippet in a file. Read the file first so you can quote the old text exactly.",
  bash: "Run a shell command and get back its output and exit code. Use this for anything the other three tools cannot do.",
};

export const tools: Anthropic.Tool[] = (Object.keys(schemas) as (keyof typeof schemas)[]).map((name) => ({
  name,
  description: descriptions[name],
  input_schema: z.toJSONSchema(schemas[name]) as Anthropic.Tool.InputSchema,
}));

export function runTool(name: string, rawInput: unknown): string {
  switch (name) {
    case "read_file": {
      const { path } = schemas.read_file.parse(rawInput);
      // Line numbers are for edit_file's benefit: they give the model something to quote.
      const numbered = readFileSync(path, "utf8")
        .split("\n")
        .map((line, i) => `${i + 1}\t${line}`)
        .join("\n");
      return clip(numbered);
    }

    case "write_file": {
      const { path, content } = schemas.write_file.parse(rawInput);
      writeFileSync(path, content, "utf8");
      return `Wrote ${content.length} characters to ${path}.`;
    }

    case "edit_file": {
      const { path, old, new: replacement } = schemas.edit_file.parse(rawInput);
      const before = readFileSync(path, "utf8");
      const hits = before.split(old).length - 1;
      // Zero and many are both failures, and the model needs to know WHICH —
      // the fix is different: reword the snippet, or add surrounding context.
      if (hits === 0) return `Error: that text does not appear in ${path}. Read the file and quote it exactly.`;
      if (hits > 1) return `Error: that text appears ${hits} times in ${path}. Include more surrounding lines to make it unique.`;
      writeFileSync(path, before.replace(old, replacement), "utf8");
      return `Replaced 1 occurrence in ${path}.`;
    }

    case "bash": {
      const { command } = schemas.bash.parse(rawInput);
      try {
        return clip(execSync(command, { encoding: "utf8", timeout: 30_000, stdio: "pipe" }) || "(no output)");
      } catch (err) {
        // A non-zero exit is information, not a crash: the model often fixes it and retries.
        const e = err as { status?: number; stdout?: string; stderr?: string };
        return clip(`exit ${e.status ?? "?"}\n${e.stdout ?? ""}${e.stderr ?? ""}`);
      }
    }

    default:
      return `No such tool: ${name}`;
  }
}
