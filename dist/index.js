#!/usr/bin/env node

// src/index.ts
import { intro, outro, spinner, isCancel, confirm, note } from "@clack/prompts";
import pc2 from "picocolors";
import { execa, execaCommand } from "execa";

// src/core.ts
import OpenAI from "openai";
import pc from "picocolors";
async function explainAndFixError(command, exitCode, output) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error(pc.red("\n\u2716 Error: OPENAI_API_KEY is not set."));
    console.error(pc.gray('Please run: export OPENAI_API_KEY="your_api_key_here"\n'));
    return null;
  }
  const openai = new OpenAI({ apiKey });
  const systemPrompt = `
You are an expert developer debugging a terminal error.
The user ran a command that failed. Your goal is to:
1. Briefly explain what went wrong (1-2 sentences).
2. If there is a clear, actionable bash command to fix the issue, provide it.

Return a JSON object EXACTLY in this format:
{
  "explanation": "...",
  "fixCommand": "..." // or null if no clear fix exists
}
Make the explanation clear, calm, and concise. Do NOT include any markdown formatting around the JSON, just return raw JSON.`;
  const userPrompt = `Command executed: ${command}
Exit Code: ${exitCode}
Error Output:
${output.slice(-2e3)}`;
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0,
      response_format: { type: "json_object" }
    });
    const content = response.choices[0].message.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    return parsed;
  } catch (error) {
    console.error(pc.red("\n\u2716 Failed to reach OpenAI API: " + error.message));
    return null;
  }
}

// src/index.ts
function formatCommand(args) {
  return args.map((arg) => {
    if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(arg)) {
      return arg;
    }
    return JSON.stringify(arg);
  }).join(" ");
}
async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(pc2.red("Please provide a command to run (e.g., cmd-rescue npm install failing-pkg)"));
    process.exit(1);
  }
  const command = formatCommand(args);
  const [executable, ...commandArgs] = args;
  console.log(pc2.gray(`> ${command}`));
  try {
    console.log();
    const child = execa(executable, commandArgs, {
      reject: false
    });
    child.stdout?.pipe(process.stdout);
    child.stderr?.pipe(process.stderr);
    const result = await child;
    if (result.exitCode === 0) {
      process.exit(0);
    }
    console.log();
    intro(pc2.inverse(pc2.bold(" \u{1F6DF} cmd-rescue ")));
    const s = spinner();
    s.start("Analyzing the error with AI...");
    const errorOutput = result.stderr || result.stdout;
    const diagnosis = await explainAndFixError(command, result.exitCode ?? 1, errorOutput);
    if (!diagnosis) {
      s.stop("Failed to analyze the error.");
      process.exit(1);
    }
    s.stop(pc2.green("Analysis Complete."));
    note(diagnosis.explanation, "Explanation");
    if (diagnosis.fixCommand) {
      const shouldFix = await confirm({
        message: `Would you like to auto-run this fix: ${pc2.cyan(diagnosis.fixCommand)}?`,
        initialValue: true
      });
      if (isCancel(shouldFix) || !shouldFix) {
        outro(pc2.gray("Fix declined. Exiting..."));
        process.exit(1);
      }
      console.log();
      s.start(`Running fix: ${diagnosis.fixCommand}...`);
      const fixChild = execaCommand(diagnosis.fixCommand, { reject: false });
      fixChild.stdout?.pipe(process.stdout);
      fixChild.stderr?.pipe(process.stderr);
      const fixResult = await fixChild;
      if (fixResult.exitCode === 0) {
        s.stop(pc2.green("Fix applied successfully!"));
        outro("\u{1F680} Error resolved!");
      } else {
        s.stop(pc2.red("The fix failed."));
        outro("You might need to debug this manually.");
        process.exit(1);
      }
    } else {
      outro("No simple fix command could be determined. Good luck debugging!");
    }
  } catch (err) {
    console.error(pc2.red("Execution failed entirely: " + err.message));
    process.exit(1);
  }
}
main().catch(console.error);
