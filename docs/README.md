# Documentation

BeamShot has documents for people who use it and for people who want to change it. This page says which one to open.

| You want to | Open | What it holds |
| --- | --- | --- |
| Use the program | [MANUAL.md](MANUAL.md) | Every tab, every control and every number on the screen, and the workflows. The **Help** tab of the program shows the same text. |
| Put the page on the internet | [PUBLISHING.md](PUBLISHING.md) | GitHub Pages and Actions, step by step. |
| Start changing the code | [DEVELOPER.md](DEVELOPER.md) | What the program is made of, how to build, run and test it, the map of the repository, the rules and the traps. |
| Understand the physics | [PHYSICS.md](PHYSICS.md) | The model: equations, units, assumptions, how it was checked, what is left out. |
| Change the calculation engine | [ENGINE.md](ENGINE.md) | The engine file by file: data structures, the worker protocol, speed, recipes for common changes. |
| Change the interface or the graphics | [INTERFACE.md](INTERFACE.md) | The tabs, the six lights, the compute pool, the graphics code and the hardware check. |
| Look up a function or a value | [API.md](API.md) | Every name of the engine, the interface and the graphics code. It is made from the code by a script. |
| Know why something is as it is | [DECISIONS.md](DECISIONS.md) | The decision log and the history of the project. |
| Improve the program | [ROADMAP.md](ROADMAP.md) | Ideas with their size and risk, and the weak points of the documents. |

## Order of reading for a new developer

1. [DEVELOPER.md](DEVELOPER.md), all of it. It is short.
2. [MANUAL.md](MANUAL.md), the chapters **Start here** and **Workflows**, and then use the program for a while.
3. [PHYSICS.md](PHYSICS.md), sections 1 and 2, and the sections of the part you will change.
4. [ENGINE.md](ENGINE.md) or [INTERFACE.md](INTERFACE.md), whichever holds your part.
5. [DECISIONS.md](DECISIONS.md) before you undo something, and [ROADMAP.md](ROADMAP.md) when you look for work.

## How the documents are kept true

A script writes [API.md](API.md), and two tests check the others against the code and against the screen. The rules, and the table of what to change when you change something, are in [DEVELOPER.md](DEVELOPER.md) section 9. The commands are:

```
npm run docs:api       # write docs/API.md from the code
npm run docs:check     # check names, paths and links, then compare the manual with every control on the screen
```

## How the documents are written

- Plain, short sentences.
- The exact text of a button, field or tab is written in **bold**, so a script can find it on the screen.
- Numbers are copied from the code or from a measurement. When a number came from a test run, the text says so.
- What is not known is written down as not known. While drafting, a marker (the word CHECK in capitals and a reason, in square brackets) shows the place; the tests do not let a marker stay.
