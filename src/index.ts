#!/usr/bin/env node
import { intro, outro, spinner, select, isCancel, confirm, note } from '@clack/prompts';
import pc from 'picocolors';
import { execa, execaCommand } from 'execa';
import { explainAndFixError } from './core';

function formatCommand(args: string[]): string {
  return args.map((arg) => {
    if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(arg)) {
      return arg;
    }

    return JSON.stringify(arg);
  }).join(' ');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(pc.red('Please provide a command to run (e.g., cmd-rescue npm install failing-pkg)'));
    process.exit(1);
  }

  const command = formatCommand(args);
  const [executable, ...commandArgs] = args;

  console.log(pc.gray(`> ${command}`));

  try {
    console.log();

    // Run the command, stream output to current terminal, but also capture it
    const child = execa(executable, commandArgs, {
      reject: false 
    });
    
    // Pipe live outputs
    child.stdout?.pipe(process.stdout);
    child.stderr?.pipe(process.stderr);

    const result = await child;

    // If it succeeded, gracefully exit
    if (result.exitCode === 0) {
      process.exit(0);
    }

    // It failed. Rescue time.
    console.log();
    intro(pc.inverse(pc.bold(' 🛟 cmd-rescue ')));
    const s = spinner();
    s.start('Analyzing the error with AI...');

    const errorOutput = result.stderr || result.stdout;
    const diagnosis = await explainAndFixError(command, result.exitCode ?? 1, errorOutput);

    if (!diagnosis) {
      s.stop('Failed to analyze the error.');
      process.exit(1);
    }

    s.stop(pc.green('Analysis Complete.'));

    note(diagnosis.explanation, 'Explanation');

    if (diagnosis.fixCommand) {
      const shouldFix = await confirm({
        message: `Would you like to auto-run this fix: ${pc.cyan(diagnosis.fixCommand)}?`,
        initialValue: true
      });

      if (isCancel(shouldFix) || !shouldFix) {
        outro(pc.gray('Fix declined. Exiting...'));
        process.exit(1);
      }

      console.log();
      s.start(`Running fix: ${diagnosis.fixCommand}...`);
      
      const fixChild = execaCommand(diagnosis.fixCommand, { reject: false });
      fixChild.stdout?.pipe(process.stdout);
      fixChild.stderr?.pipe(process.stderr);
      
      const fixResult = await fixChild;
      if (fixResult.exitCode === 0) {
        s.stop(pc.green('Fix applied successfully!'));
        outro('🚀 Error resolved!');
      } else {
        s.stop(pc.red('The fix failed.'));
        outro('You might need to debug this manually.');
        process.exit(1);
      }
    } else {
      outro('No simple fix command could be determined. Good luck debugging!');
    }

  } catch (err: any) {
    console.error(pc.red('Execution failed entirely: ' + err.message));
    process.exit(1);
  }
}

main().catch(console.error);
