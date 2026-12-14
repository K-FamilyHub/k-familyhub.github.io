# Family Hub

A bright, kid-friendly family command centre for a kitchen iPad (landscape).

- **Home:** today's calendar, Ready for tomorrow, countdowns, kids' quest progress, reminders, dinner, shopping and notes.
- **Calendar:** week, month and list views, coloured by person, with a "whose things" filter.
- **Lists and Meals:** kept on the iPad.
- **Photos:** a screensaver that runs when nobody has touched the iPad for a while. Photos stay on the iPad.

## Privacy

- This site holds **no family data**: no names, events or keys are in this repo.
- The iPad reads two private repos with its own fine-grained GitHub key. The key can only read those repos (Contents: read-only).
- Private calendars only ever arrive as "Busy" or "Free".
- Delete the key on GitHub and the iPad is cut off. Its calendar is wiped at the next check, and any copy older than 48 hours is dropped anyway.
- This site has its own web address, so it can't see any other app's storage.
- Settings are behind a grown-up code. The code is stored as a PBKDF2 hash.

## Checks

```
node --test tests/*.test.mjs
```
