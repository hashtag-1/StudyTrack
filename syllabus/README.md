# Syllabus data format

Syllabus content lives **only** here. The app discovers it through `index.json`; no subject, unit or topic is hard-coded in the UI.

```
syllabus/
├─ index.json                         faculties → programs → semesters (each with a `path`)
└─ faculties/<faculty>/programs/<program>/semester-N/
   ├─ syllabus.json                   semester manifest: curriculum info + list of subject files
   └─ subjects/<subject>.json         units → topics → (optional) subtopics
```

## Rules
- **IDs are permanent.** Progress is stored against subtopic IDs. Never renumber or reuse an ID. To add a topic, give it a *new* ID; to retire one, delete it (saved progress is kept, just hidden).
- A topic without `subtopics` is trackable as-is (it becomes one implicit subtopic with the topic's own id).
- Keep the original wording; note extraction quirks in `extractionNotes`.
- `curriculum.verification` is `verified`, `user-supplied` or `needs-manual-verification` and is shown in Settings.

## Add a semester
1. Create `semester-7/syllabus.json` and `semester-7/subjects/*.json` (copy Semester 6 as a template).
2. Register it in `syllabus/index.json` under the program's `semesters`.
3. `npm run syllabus:validate` (checks unique IDs, structure, paths).
4. Optional: `npm run syllabus:seed`, then run `supabase/seed/syllabus.sql` in the Supabase SQL editor to refresh the read-only mirror tables.
5. Deploy. No application code changes are needed.

## Add a faculty / program
Add it to `index.json` (`faculties[].programs[]`) and create the folder tree above.
