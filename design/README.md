# Design files

- `styles.css`: the single stylesheet. Import it once (for example in `src/main.tsx`). Sections: tokens, base, shell, buttons, cards, tables, pills, tabs, forms, dialog, task status steps, structure chart, layout helpers, optional focus styles.
- `reference/`: the 34 prototype screens as plain HTML that uses `styles.css`. Copy markup and class names from here into React components.
- `index.html`: a list of the reference screens.

Colors are CSS variables in `:root`. Font is Inter (loaded by an `@import` at the top of `styles.css`; self-host it if the app must work offline).

Every class and inline style in the 34 screens maps to a rule in `styles.css`: none are missing and none are left inline. This was checked by reading the files, not by rendering both versions side by side, so compare a few screens in a browser before relying on it.

Not in the prototype and therefore not styled: hover and pressed states, a collapsing sidebar for narrow screens, and a light theme. Section 15 adds optional keyboard focus outlines and a disabled button style.

The structure chart in the reference screens is drawn as SVG. For React Flow, use the `org-node` and `org-edge` classes in section 13.
