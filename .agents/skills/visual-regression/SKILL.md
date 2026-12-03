---
name: visual-regression
description: Capture and compare isolated USACO IDE browser or Electron visuals tied to an exact candidate SHA.
---

# Visual regression

Read [the harness entry point](../../../harness/START.md) and [development procedures](../../../docs/operations/development.md). Use the approved XÆ°á»Ÿng browser harness for applicable flows after validating containment. Browser-only fixture or static evidence can be useful when its scope is recorded.

Record the candidate SHA, task and flow, runtime and surface, OS/browser and versions, viewport and pixel ratio, fonts, theme, animation handling and synthetic fixture. Keep profiles and output in separate task-owned directories. Verify loaded CSS, fonts, assets and order when validating frontend packaging.

Keep current captures separate from accepted goldens. Seek owner approval before adopting a golden. Classify unavailable browser, Electron, or containment evidence as BLOCKED.
