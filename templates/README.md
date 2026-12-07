# Post templates

Edit these files to change how posts look. The bot reads them again for every post, so **no
restart is needed**. Check the result before the next post goes out:

```bash
npm run preview
```

`{{name}}` is replaced with a value. A line whose values are all empty is left out (for example
the explanation line when a question has none). A misspelled name stops that post, and the log
says which file; `npm run preview` and `npm run check` report it too.

| File | Used for | Values |
|---|---|---|
| `question.txt` | Question post | `subject`, `source`, `question`, `options`, `revealTime`, `revealHours`, `appLink` |
| `answer.txt` | Answer comment | `answer`, `explanation`, `appLink` |
| `schedule.txt` | Tonight's quizzes | `count`, `date`, `items` |
| `schedule-item.txt` | One quiz in `items` (no link here: the link goes in the comment) | `number`, `time`, `subject`, `minutes`, `url` |
| `schedule-comment.txt` | First comment under the schedule post, with the link | `url` |
| `reminder.txt` | Before the first quiz (off unless `REMINDER_TIME` is set) | `minutesLeft`, `subject`, `date`, `time`, `url` |
| `wrapup.txt` | Participant counts | `total`, `items` |
| `wrapup-item.txt` | One subject in `items` | `subject`, `participants` |

Times read like `রাত ৯টা` or `রাত ৯:৩০টা`, so `{{revealTime}}য়` reads `রাত ৮:৩০টায়`.
