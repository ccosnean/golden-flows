#!/usr/bin/env node
// Stands in for GitHub's own command: one pull request, kept in the file FAKE_GH.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const file = process.env.FAKE_GH;
const args = process.argv.slice(2);
appendFileSync(`${file}.log`, `${args.join(" ")}\n`);
const state = JSON.parse(readFileSync(file, "utf8"));
const after = (name) => args[args.indexOf(name) + 1];
const answers = {
  ".head.sha": state.head,
  ".title": state.title,
  ".html_url": state.url,
  '.body // ""': state.body ?? "",
};
if (args[0] === "run" && args[1] === "list") {
  console.log("false");
} else if (args[0] === "run" && args[1] === "view") {
  console.log("");
} else if (args.includes("PATCH")) {
  const [, name, path] = /^(\w+)=@(.*)$/.exec(after("--field")) ?? [];
  writeFileSync(file, JSON.stringify({ ...state, [name]: readFileSync(path, "utf8") }));
} else if (after("--jq") in answers) {
  console.log(answers[after("--jq")]);
} else {
  console.error(`The fake gh doesn't know: ${args.join(" ")}`);
  process.exit(1);
}
