# 2. An action carries its own hotspot

**Decision:** in version 2 an action is an object with its text, type, target, value and hotspot.

**Why:** version 1 had texts in one list and hotspots in another, joined by position, so removing an
action silently moved the hotspots of the others. The type and target also let a viewer or an agent
understand an action without parsing a sentence. The text stays what people read and what history
compares.
