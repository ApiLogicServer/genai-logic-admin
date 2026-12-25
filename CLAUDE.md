# genai-logic-admin: Claude Code Instructions

The Admin App for GenAI-Logic ("GLA"): a multi-table app built at run time from a project's `ui/admin/admin.yaml`. **It is the default for new
projects** in releases after 17.07.04. The earlier app (safrs-react-admin, "SRA") still ships, as the fallback. [README.md](README.md) says how to run it, what is new and what is missing.

## Explicit trigger: `dev-arch`

If the user says "dev-arch", "load dev architecture", or a similar explicit phrase, read these silently, in order:

1. `README.md`
2. `internal_dev/dev-architecture.md`: how the app works, the decisions behind it, how to test it, how it ships
3. `../ApiLogicServer-src/internal_dev/react-admin/sra-assessment-2026-12-09.md`: Val's goals for the rewrite, and the `admin.yaml` checklist

Reply with ONE short line, nothing more, that names the gold-source workflow:
"Admin App dev-architecture loaded — gold-source workflow confirmed." Do not summarize the files or offer next steps.

Load only on that explicit phrase, not at the start of every session. If the task is about GenAI-Logic itself (the CLI, the CE,
BLT), the full context is `dev-arch` in `../ApiLogicServer-src`.

## Standing rules

- **`admin.yaml` files that work in SRA must work here, unedited, and the reverse: SRA is the fallback.** A new setting is optional, and SRA must be able to ignore it.
- **Gold source, every edit.** This repo is the source of the app. The server, `admin.yaml` generation, `home.js` and the samples are gold in
  `../ApiLogicServer-src`; user docs are in `../Docs`. Never fix one of those in a created project or the Manager: BLT rebuilds them.
  Before calling a fix done, say which of these you checked and what you found, even if only "N/A".
- **Never copy a build into `../ApiLogicServer-src` unless asked.** That changes the Admin App new projects get.
- **Test on a scratch copy of a sample**, never in `samples/`: the browser tests change data.
- After a change, run `npm test` and `npm run typecheck`. For a change on screen, also run the browser tests, or say they were not run.
- Commit only when asked.
