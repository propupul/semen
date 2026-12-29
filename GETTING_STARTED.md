# Your first time with Semen

No experience necessary.

Open the Reproduction Lab on the project website, or save each example as a UTF-8 file named `first.semen` and run `python3 semen.py first.semen`. Try changing the values before you run it. The goal is to predict what the program will do.

## Conception Mode: understand before you reproduce

In the browser playground, choose **Conception Mode** (the lesson buttons do this for you).

1. **Predict:** Write down what you expect the output to be.
2. **Run:** Click **Record steps**. The program executes once, locally in your browser.
3. **Investigate:** Use **Next step** and **Previous** to review the actual execution. Watch the highlighted instruction, the explanation, the variables it can access, and the output so far. **Restart** rewinds the recording; **Finish** shows the final result.
4. **Modify:** Change a value or instruction and record again. Does your prediction still hold?
5. **Make:** Write your own program for the suggested challenge.

The recording is a replay, not a live paused process. It captures up to 400 events, then still reports the final result of the bounded run. Variable previews are bounded; very large values and scopes can be shortened. The command-line interpreter runs the same language without this visual replay.

## Say something

```text
print "Hello, world!"
```

Output: `Hello, world!`

**Try it:** Replace the words between the quotes with your own message.

**Make it yours:** Write a program that prints three different messages.

## Remember a value

```text
let name be "Luis"
let number be 7
print "Hello, " plus name
print number times 6
```

Output:

```text
Hello, Luis
42
```

**Try it:** Use your name instead and change the number. A variable is a value you can refer to by name.

**Make it yours:** Calculate the cost of three identical items.

## Make a decision

```text
let age be 18

if age is at least 18
    print "Access granted"
otherwise
    print "Access denied"
end
```

Output: `Access granted`

**Try it:** Change 18 to 17 on the first line. Only one path is executed. The word `end` closes the decision.

**Make it yours:** Decide whether a room is too warm.

## Work through a list

```text
let expenses be [10, 15, 7]
let total be 0

for each expense in expenses
    set total to total plus expense
end

print total
```

Output: `32`

**Try it:** Add another expense to the list. Before running the program, calculate the new expected total. A loop visits each item in order.

**Make it yours:** Total a shopping list with your own prices.

## Review an AI draft

You asked for a warning whenever disk usage is 90% or higher. Can you catch a mistake in the draft before running it?

Open **Review AI code** on the website. You can also [start the playground locally](README.md#reproduction-lab) and open [the exercise](http://localhost:8000/#review). The program uses sample numbers. It never reads your disk.

1. Read the condition aloud. Predict what the program will print at exactly 90%.
2. Choose **Test three cases**. Compare the requested behavior with the actual output at 89%, 90%, and 91%.
3. Change the highlighted comparison and run the checks again. Find the wording that passes all three.
4. Choose **Step through at 90%**. In Conception Mode, use **Next step** to see which branch the program takes.

Try the same review with a different threshold. Which three values would you choose if the warning should start at 75%?

## When something goes wrong

Choose **Fix a typo** in the Reproduction Lab, or try this small program.

```text
let age be 19
if age is greater then 18
    print "Welcome"
end
```

1. Press **Run code**. Line 2, column 19 points to `then`. For a comparison, the word you want is `than`.
2. Look at the **Working example** below the output. It runs by itself and may use different values. Your program stays as you wrote it.
3. Choose **Go to mistake**, type `than` over the selected word and run again. You should see `Welcome`.

Try changing the age to 18. The program runs and prints nothing. Think about why. What would you change if 18 should also count?

If you use Conception Mode, jump to the last step to see the suggestion. On the command line, the arrow and example appear below the message.

### Check a boundary

Suppose you want a warning when a disk reaches 90% full. Choose **Check a boundary** in the playground and press **Run code**. The draft says `is greater than or equal to`. Choose **Go to mistake** to select those words. Replace them with `is at least`.

Run it three times, changing only the first line. You should see `OK` at 89, `Warn` at 90 and `Warn` at 91. Now try `is greater than`. Which result changes?

| What you might write | What Semen accepts | Does 90 count? |
| --- | --- | --- |
| `is greater than or equal to 90` | `is at least 90` | Yes |
| `is less than or equal to 90` | `is at most 90` | Yes |
| `is equal to 90` | `is 90` | Only 90 |

### Common mistakes

| If you wrote | What to try |
| --- | --- |
| `If x is 5` | Use lowercase `if` to start a decision. |
| `if name = "Bob"` | Use `if name is "Bob"`. Keep the quotes around the text. |
| `print f()` when `f` needs one value | Put a value inside the parentheses, as in `print f(5)`. |
| `if x = 5` | Use `if x is 5` to compare values. |
| `set y to 3` before creating `y` | Start with `let y be 3`. Use `set` when the value changes. |
| `print "Total: " plus total` when `total` is a number | Write `print "Total:"` on one line and `print total` on the next. |

### Working with lists

Semen can't pick out a single item with `names[0]` yet. A `for each` loop visits every item. You can use that to count the items, too. There is no built-in `length of` instruction.

```text
let names be ["Ada", "Bob"]
let count be 0
for each name in names
    print name
    set count to count plus 1
end
print count
```

This prints both names and then `2`. Try replacing the list with `[]`. What number should you get?

### A mistake that happens while your program runs

```text
let denominator be 0
print 100 divided by denominator
```

The runtime tells you where division by zero happened. Change the denominator to 4. The result is 25. You've reproduced and fixed your first bug.

The interpreter uses a strict grammar, not natural-language guessing. If you're ready for more, read the [language reference](README.md#language-reference).
