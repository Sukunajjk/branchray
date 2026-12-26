# Branchray roadmap

The first release follows a request across React and Laravel, compares literal response fields and opens affected source lines. The [validation runs](docs/validation.md) show where coverage drops on larger projects.

## Next priorities

- **Generated clients and custom prefixes.** Support explicit mappings between client wrappers, Laravel route groups and base URLs. Show which mapping produced a link.
- **Coverage explanations.** Group unmatched requests, dynamic URLs and parser failures by cause. Let reviewers jump from each group to a source example.
- **Response coverage.** Trace more resource collections and conditional fields. Test cases where two response shapes disagree before emitting a finding.

## Further exploration

- Resolve project-specific TypeScript path aliases from local configuration.
- Keep large graph navigation responsive by reusing analysis of unchanged files.
- Evaluate Inertia page props as a separate source of server-to-component links.

To suggest a priority, include a small example of the path you need to trace and the result you would expect.
