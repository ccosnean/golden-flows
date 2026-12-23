# 7. Variants are made of axes

**Decision:** a project names the ways its flows differ (axes: screen, theme, language, or anything
else) and the options of each. An option says once what it sets, such as a width and a height. A
variant is one option of every axis. Reading a recording, a build or an index checks that:

- every variant has one option on every axis, and no two variants have the same ones;
- a variant was recorded with exactly what its options set;
- a setting that no axis sets is the same in every variant;
- the options of an axis all set the same things, and no two axes set one thing.

**Why:** with free names, "Tablet" could be one size in one variant and another in the next, and the
viewer could only offer a flat list. Now a label can't stray from what was recorded, and each axis gets
a control of its own.

**Names:** a variant is called after its options that aren't the first of their axis (`tablet-dark`),
and `default` when there are none. So a project can add an axis, or an option after the first, and
every history goes on. Changing which option is first starts new histories.

**The cost:** when an axis or option is removed, the index no longer shows what only it had. The builds
still have it.
