# File formats

Files with a `.opossum` extension are zip-archives containing:

- `input.json` (required): the resource tree, signals and project metadata.
- `output.json` (optional): the audit results.
- `split-info.json` (optional): read-only rules for split projects.

JSON schemas for the [input](../src/ElectronBackend/input/OpossumInputFileSchema.json),
[output](../src/ElectronBackend/input/OpossumOutputFileSchema.json) and
[split metadata](../src/ElectronBackend/input/OpossumSplitInfoSchema.json) files describe the fields in detail.
Example files can be found under [example files](../example-files/).

### Input file

It has to be generated through external tools and provided to the app. Contains four required main fields:

- `metadata`: contains some project-level information,
- `resources`: defines the file tree,
- `externalAttributions`: contains all attributions which are provided as signals (preselected signals will be
  automatically used by the app to create attributions in the output file),
- `resourcesToAttributions`: links attributions to file paths,

There are additional fields which are optional:

- `config.classifications`: a mapping of non-negative integer classification values (as JSON object keys) to human-readable labels.
  Signals refer to these values through their `classification` field. By convention, zero represents unrestricted usage and higher values indicate increasing restrictions.
- `frequentLicenses`: A list of licenses that can be selected in a dropdown when the user enters a license name.
- `attributionBreakpoints`: a list of folder paths where attribution inference stops, e.g. `node_modules`.
- `filesWithChildren`: a list of folders that are treated as files. This can be used to attach another file tree to
  files like `package.json`, usually also setting an attribution breakpoint.
- `baseUrlsForSources`: a map from paths to the respective base url. The base url should contain a {path} placeholder.
  E.g.

  ```json
  "baseUrlsForSources": {
    "/": "https://github.com/opossum-tool/opossumUI/blob/main/{path}"
  }
  ```

- `externalAttributionSources`: used to store a mapping of short names for attribution sources to full names and priorities used for sorting in the PackagePanel. Entries with higher numbers have a higher priority. E.g.:

  ```json
  "externalAttributionSources": {
    "SC": {
      "name": "ScanCode",
      "priority": 1
    }
  }
  ```

### Output file

Contains four main fields:

- `metadata`: contains some project-level information,
- `manualAttributions`: contains all attributions created by the user or preselected,
- `resourcesToAttributions`: links attributions to file paths,
- `resolvedExternalAttributions`: used to store which signal attributions have been resolved, as they are hidden in the
  UI.

Entries in `manualAttributions` can contain an optional `aiAttributes` object with metadata about AI-generated attributions:

- `fields`: an optional object with optional entries for `packageName`, `packageNamespace`, `packageType`, `packageVersion`, `url`, `licenseName`, `copyright`, and `firstParty`. Each entry can contain:
  - `value`: the original AI value, a string except for the boolean `firstParty` field.
  - `reason`: an optional plain-text explanation, including the reason for a deferral.
  - `details`: optional Markdown evidence and explanations.
  - `deferred`: an optional boolean indicating that the field requires human review.
  - `reviewed`: an optional boolean recording human review of a deferred field.
- `humanModified`: deprecated. Older files may still contain this flag; it is accepted on import and ignored. OpossumUI no longer writes it, since modification status is derived from the field values instead.
- `deferredFields`: a legacy object, whose presence marks the attribution as deferred. Superseded by `fields`

Modification status is derived by comparing the current top-level values with their original AI values. An omitted field entry or an omitted `value` establishes an empty original value (`false` for `firstParty`), so entering a value counts as a modification. Empty and missing current text values are equivalent. Legal fields are excluded from modification tracking for first-party attributions.

AI attributions without `fields` have no known original values, so modification tracking is unavailable, regardless of whether `deferredFields` is present. Their imported `humanModified` flag is ignored, and edits do not produce AI modification indicators. Saving keeps `fields` absent. If `fields` is present, even as `{}`, the field-level modification rules apply regardless of whether `deferredFields` is also present.

Producers should initially write each nonempty AI value both at the top level and in its field metadata, including unconfirmed guesses marked as deferred. Subsequent differences represent human edits; reverting all differences clears modification status. Comments are not tracked as AI fields.

Omitted field metadata remains omitted when saving, even after human edits. Explicitly provided field entries, including empty objects, are preserved. An empty `fields` object is retained to distinguish new-style tracking from legacy metadata.

Additional properties in `aiAttributes` are preserved when loading and saving the file.

### Split metadata

When a project is split for collaborative work, `split-info.json` stores a non-empty `readonlyRules` array.
Each rule contains a resource `path` and a `readonly` boolean describing access to that part of the resource tree.
OpossumUI uses these rules to restrict editing in the split files and merge their results later.
