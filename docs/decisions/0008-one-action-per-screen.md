# 8. One action leads from a screen to the next

**Decision:** a step has one `action`, or none, and never a list of them. An SDK refuses a second
action before the next step, at the line that does it.

**Why:** after the first action the screen has changed, so the place of a second one on the picture is a
guess. With one, a person can walk through a flow by doing what the user does, and what each action
changes is recorded.

**Older recordings** had several. They are read as one: the texts joined with an arrow, at the place of
the first that has one.

**The cost:** a form with five fields is five screens. That is also what shows a field that breaks.
