# Your first time with Semen

No experience necessary.

Open the Reproduction Lab on the project website, or save each example as a UTF-8 file named `first.semen` and run `python3 semen.py first.semen`. Try changing the values before you run it. The goal is to predict what the program will do.

## Say something

```text
print "Hello, world!"
```

Output: `Hello, world!`

**Try it:** Replace the words between the quotes with your own message.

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

## When something goes wrong

```text
let denominator be 0
print 100 divided by denominator
```

The runtime tells you where division by zero happened. Change the denominator to 4. The result is 25. You've reproduced and fixed your first bug.

The interpreter uses a strict grammar, not natural-language guessing. If you're ready for more, read the [language reference](README.md#language-reference).
